import { z } from "zod";
import { db } from "@/lib/db";
import { mentorContext } from "@/lib/mentor/context";
import { mentorTurn, type MentorEvent, type StoredTurn } from "@/lib/ai/mentor";
import { istYmd } from "@/lib/planner/service";

const body = z.object({ threadId: z.number().int().positive().nullable(), message: z.string().trim().min(1).max(4000) });

/**
 * One chat turn, streamed as NDJSON lines:
 *   {"t":"thread","id":1} · {"t":"status","d":"searching the web…"} · {"t":"text","d":"..."} · {"t":"done",...} · {"t":"error","d":"..."}
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ error: "Cross-origin request refused" }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Message must be 1–4000 characters" }, { status: 400 });
  const { message } = parsed.data;

  let threadId = parsed.data.threadId;
  if (threadId && !(await db.chatThread.findUnique({ where: { id: threadId }, select: { id: true } }))) return Response.json({ error: "Chat not found" }, { status: 404 });
  if (!threadId) threadId = (await db.chatThread.create({ data: { title: message.replace(/\s+/g, " ").slice(0, 70) } })).id;

  const history = (await db.chatMessage.findMany({ where: { threadId }, orderBy: { id: "asc" } })).map(
    (m): StoredTurn => ({ role: m.role as StoredTurn["role"], text: m.text, apiJson: m.apiJson, provider: m.provider }),
  );

  // Attach the data snapshot on the first turn, and again once a day, as part of the user turn
  // (never by editing earlier turns or the system prompt).
  const today = istYmd(new Date());
  const hasToday = history.some((t) => t.role === "USER" && t.apiJson?.includes(`<data as_of="${today}">`));
  const userContent = hasToday ? message : `<data as_of="${today}">\n${JSON.stringify(await mentorContext(db))}\n</data>\n\n${message}`;
  const userMsg = await db.chatMessage.create({ data: { threadId, role: "USER", text: message, apiJson: userContent } });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: object) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      send({ t: "thread", id: threadId });
      try {
        const r = await mentorTurn(history, userContent, (e: MentorEvent) => send(e));
        const saved = await db.chatMessage.create({
          data: { threadId: threadId!, role: "ASSISTANT", text: r.text, apiJson: r.apiJson, provider: r.provider, model: r.model, citationsJson: JSON.stringify(r.citations) },
        });
        await db.chatThread.update({ where: { id: threadId! }, data: { updatedAt: new Date() } });
        send({ t: "done", id: saved.id, citations: r.citations, model: r.model });
      } catch (e) {
        // Keep the history strictly alternating: a failed turn leaves no trace.
        await db.chatMessage.delete({ where: { id: userMsg.id } }).catch(() => {});
        if (!history.length) await db.chatThread.delete({ where: { id: threadId! } }).catch(() => {});
        send({ t: "error", d: errorText(e), resetThread: !history.length });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

function errorText(e: unknown): string {
  const err = e as { status?: number; message?: string; constructor?: { name?: string } };
  if (err?.status === 401) return "Anthropic rejected the API key (401). Check ANTHROPIC_API_KEY, or add GEMINI_API_KEY as a fallback.";
  if (err?.status === 429) return "Rate limited. Try again in a minute.";
  if (err?.status === 400 && /credit/i.test(err.message ?? "")) return "No API credits left on the Anthropic account. Add GEMINI_API_KEY to keep chatting.";
  return err?.message ?? "Something went wrong.";
}
