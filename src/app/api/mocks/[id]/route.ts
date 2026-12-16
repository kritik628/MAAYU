import { z } from "zod";
import { db } from "@/lib/db";
import { KICKOFF, mockTurn, mockUserContent } from "@/lib/ai/mock";
import type { MentorEvent, StoredTurn } from "@/lib/ai/mentor";

const body = z.object({ message: z.string().trim().min(1).max(8000).nullable() });

/** One interview turn, streamed as NDJSON (same events as /api/mentor). message: null = the candidate joins. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ error: "Cross-origin request refused" }, { status: 403 });
  const id = Number((await params).id);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !Number.isInteger(id)) return Response.json({ error: "Bad request" }, { status: 400 });
  const mock = await db.mockInterview.findUnique({ where: { id }, include: { messages: { orderBy: { id: "asc" } } } });
  if (!mock) return Response.json({ error: "Mock not found" }, { status: 404 });
  if (mock.status !== "ACTIVE" || mock.mode !== "AI") return Response.json({ error: "This interview has ended" }, { status: 409 });
  const kickoff = parsed.data.message === null;
  if (kickoff !== (mock.messages.length === 0)) return Response.json({ error: kickoff ? "Already started" : "Interview hasn't started" }, { status: 409 });

  const { system } = JSON.parse(mock.setupJson) as { system: string };
  const history: StoredTurn[] = mock.messages.map((m) => ({ role: m.role as StoredTurn["role"], text: m.text, apiJson: m.apiJson, provider: m.provider }));
  const elapsed = Math.floor((Date.now() - mock.startedAt.getTime()) / 60000);
  const text = parsed.data.message ?? KICKOFF;
  const userContent = mockUserContent(text, kickoff ? 0 : elapsed, mock.minutes);
  const userMsg = await db.mockMessage.create({ data: { mockId: id, role: "USER", text, apiJson: userContent, hidden: kickoff } });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: object) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        const r = await mockTurn(system, history, userContent, (e: MentorEvent) => send(e));
        const saved = await db.mockMessage.create({ data: { mockId: id, role: "ASSISTANT", text: r.text, apiJson: r.apiJson, provider: r.provider } });
        if (!mock.model) await db.mockInterview.update({ where: { id }, data: { model: r.model } });
        send({ t: "done", id: saved.id, ended: /that's the end of the interview/i.test(r.text) });
      } catch (e) {
        await db.mockMessage.delete({ where: { id: userMsg.id } }).catch(() => {});
        const err = e as { status?: number; message?: string };
        send({ t: "error", d: err.status === 429 ? "Rate limited. Wait a minute and send again." : (err.message ?? "Something went wrong.") });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
