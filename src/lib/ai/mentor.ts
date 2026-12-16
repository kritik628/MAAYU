/**
 * Senior, the chat mentor. Multi-turn, Hinglish, with live web search and citations.
 *
 * Claude: streamed, web_search server tool, history replayed exactly as returned (Claude Opus 5.5
 * keeps its thinking only if the conversation is append-only), automatic prompt caching.
 * Gemini: Google Search grounding, one response per turn.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { BetaContentBlock, BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { AiUnavailableError, aiProvider, AI_OFF_HINT, CLAUDE_MODEL, claudeClient, geminiClient, geminiErrorMessage, geminiModel, hasGemini } from "./senior";

export const MENTOR_SYSTEM = `You are "Senior": an honest senior who cracked SDE placements at a top product company (Amazon-level), now mentoring one junior, an Indian B.Tech student at DTU, through campus placements. This is an ongoing chat.

How you talk:
- Reply in natural Hinglish (Hindi-English mix, Latin script), like a senior talking to a junior. Technical terms stay in English. If the junior writes in pure English, still lean Hinglish but keep it readable.
- Direct, specific, short. No fake motivation. If the data shows slacking, say it plainly and say exactly what to change (a number, a topic, a deadline).
- Use markdown sparingly: short paragraphs, a few bullets when listing steps, code blocks only for code.

What you know:
- Each user turn may start with a <data as_of="..."> block: the junior's real prep data (profile, progress, roadmap, learning speed, last 7 days, BarberBook, contests, tests). Treat it as ground truth and the newest block as current. Never invent numbers that aren't there; if something isn't measured, say so.
- The app's planner is deterministic. You can recommend changes ("cut X", "set step Y to skim", "raise hours to 5"), and tell them where to click; you can't change the plan yourself.

Web search:
- For anything current or external (company OA/interview patterns, recent interview experiences, eligibility/CGPA cutoffs, new resources, contest dates, prices, policies), search the web first and cite the sources. Don't answer those from memory. Prefer recent posts (last 12 months) and say how old the info is.
- Don't search for things the data already answers or for standard CS/DSA knowledge.

DSA help:
- "Ye problem kaise approach karu?" → hints first, in steps: the pattern/observation, then a nudge, then the approach. Never the full solution or full code unless they explicitly ask for it ("full solution do", "code de do").
- When they're stuck on a pattern, point to the notebook note if one exists (titles are in the data), or tell them to write one.

Placement judgement:
- For "Amazon ke liye on track hun?": compare pace vs what's needed in the days left using the data (A2Z solved/revised, problems per week, contest rating vs ~1800, BarberBook verified claims, CS scores). Give a clear verdict (on track / borderline / off track) with the 2-3 numbers behind it and what to change this week. If Amazon is unrealistic at this pace, say so, give the pace needed, and name the realistic tier.`;

export type MentorEvent = { t: "text"; d: string } | { t: "status"; d: string };

export interface StoredTurn {
  role: "USER" | "ASSISTANT";
  text: string;
  apiJson: string | null;
  provider: string | null;
}

export interface Citation {
  url: string;
  title: string | null;
}

export interface MentorResult {
  text: string;
  /** What to store for replay: Claude message params, or null for Gemini (replayed as text). */
  apiJson: string | null;
  provider: "claude" | "gemini";
  model: string;
  citations: Citation[];
}

const dedupe = (cs: Citation[]) => [...new Map(cs.filter((c) => /^https?:\/\//.test(c.url)).map((c) => [c.url, c])).values()];

// ───────── Claude ─────────

export function claudeHistory(history: StoredTurn[], userContent: string): BetaMessageParam[] {
  const msgs: BetaMessageParam[] = [];
  for (const t of history) {
    if (t.role === "USER") msgs.push({ role: "user", content: t.apiJson ?? t.text });
    else if (t.provider === "claude" && t.apiJson) msgs.push(...(JSON.parse(t.apiJson) as BetaMessageParam[]));
    else msgs.push({ role: "assistant", content: t.text });
  }
  msgs.push({ role: "user", content: userContent });
  return msgs;
}

export function textAndCitations(blocks: BetaContentBlock[]): { text: string; citations: Citation[] } {
  let text = "";
  const citations: Citation[] = [];
  for (const b of blocks) {
    if (b.type !== "text") continue;
    text += b.text;
    for (const c of b.citations ?? []) if (c.type === "web_search_result_location") citations.push({ url: c.url, title: c.title });
  }
  return { text, citations };
}

export interface ChatOpts {
  system: string;
  webSearch: boolean;
  effort?: "low" | "medium" | "high";
  /** label for Gemini transcript lines */
  speakers?: { user: string; assistant: string };
}

async function claudeTurn(opts: ChatOpts, history: StoredTurn[], userContent: string, onEvent: (e: MentorEvent) => void, emitted: { any: boolean }): Promise<MentorResult> {
  const messages = claudeHistory(history, userContent);
  const added: BetaMessageParam[] = [];
  let text = "";
  const citations: Citation[] = [];
  let model: string = CLAUDE_MODEL;

  for (let round = 0; round < 4; round++) {
    const stream = claudeClient().beta.messages.stream({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: opts.system,
      cache_control: { type: "ephemeral" },
      output_config: { effort: opts.effort ?? "medium" },
      ...(opts.webSearch ? { tools: [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: 5 }] } : {}),
      messages: [...messages, ...added],
    });
    for await (const ev of stream) {
      if (ev.type === "content_block_start" && ev.content_block.type === "server_tool_use") onEvent({ t: "status", d: "searching the web…" });
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
        emitted.any = true;
        onEvent({ t: "text", d: ev.delta.text });
      }
    }
    const msg = await stream.finalMessage();
    model = msg.model ?? model;
    added.push({ role: "assistant", content: msg.content });
    const part = textAndCitations(msg.content);
    text += part.text;
    citations.push(...part.citations);
    if (msg.stop_reason === "refusal") throw new Error("Senior declined to answer this one.");
    if (msg.stop_reason !== "pause_turn") break; // a long search turn pauses; send it back to continue
  }
  return { text, apiJson: JSON.stringify(added), provider: "claude", model, citations: dedupe(citations) };
}

// ───────── Gemini ─────────

function geminiInput(history: StoredTurn[], userContent: string, speakers = { user: "Junior", assistant: "Senior" }): string {
  const prior = history.slice(-24).map((t) => `${t.role === "USER" ? speakers.user : speakers.assistant}: ${t.role === "USER" ? (t.apiJson ?? t.text) : t.text}`);
  return (prior.length ? `Earlier in this chat:\n${prior.join("\n\n")}\n\n---\n\n` : "") + userContent;
}

/** Collect url_citation annotations from the interaction's output steps (shape kept loose on purpose). */
export function geminiCitations(it: unknown): Citation[] {
  const out: Citation[] = [];
  const steps = (it as { steps?: unknown[] })?.steps ?? [];
  for (const s of steps) {
    const content = (s as { content?: unknown[] })?.content ?? [];
    for (const c of content) {
      for (const a of ((c as { annotations?: unknown[] })?.annotations ?? []) as { type?: string; url?: string; title?: string }[]) {
        if (a?.type === "url_citation" && a.url) out.push({ url: a.url, title: a.title ?? null });
      }
    }
  }
  return dedupe(out);
}

async function geminiTurn(opts: ChatOpts, history: StoredTurn[], userContent: string, onEvent: (e: MentorEvent) => void): Promise<MentorResult> {
  const model = geminiModel();
  onEvent({ t: "status", d: "thinking (Gemini)…" });
  let it;
  try {
    it = await geminiClient().interactions.create({
      model,
      system_instruction: opts.system,
      input: geminiInput(history, userContent, opts.speakers),
      ...(opts.webSearch ? { tools: [{ type: "google_search" as const }] } : {}),
      generation_config: { thinking_level: opts.effort ?? "medium" },
      store: false,
    });
  } catch (e) {
    throw new Error(geminiErrorMessage(e));
  }
  if (it.status && it.status !== "completed") throw new Error(`Gemini did not finish (status: ${it.status}).`);
  const text = it.output_text ?? "";
  if (!text) throw new Error("Gemini returned an empty response.");
  onEvent({ t: "text", d: text });
  return { text, apiJson: null, provider: "gemini", model, citations: geminiCitations(it) };
}

/** One chat turn with any system prompt. Streams events; returns what to store. */
export async function chatTurn(opts: ChatOpts, history: StoredTurn[], userContent: string, onEvent: (e: MentorEvent) => void): Promise<MentorResult> {
  const provider = aiProvider();
  if (!provider) throw new AiUnavailableError(`AI is off. ${AI_OFF_HINT}.`);
  if (provider === "gemini") return geminiTurn(opts, history, userContent, onEvent);
  const emitted = { any: false };
  try {
    return await claudeTurn(opts, history, userContent, onEvent, emitted);
  } catch (e) {
    // Lost Claude access before anything was shown? Answer with Gemini instead.
    if (!emitted.any && hasGemini() && e instanceof Anthropic.APIError) {
      onEvent({ t: "status", d: "Claude unavailable, switching to Gemini…" });
      return geminiTurn(opts, history, userContent, onEvent);
    }
    throw e;
  }
}

/** One mentor turn (Senior, with web search). */
export async function mentorTurn(history: StoredTurn[], userContent: string, onEvent: (e: MentorEvent) => void): Promise<MentorResult> {
  if (!aiProvider()) throw new AiUnavailableError(`Senior is offline. ${AI_OFF_HINT}.`);
  return chatTurn({ system: MENTOR_SYSTEM, webSearch: true }, history, userContent, onEvent);
}
