/**
 * The one module that talks to an AI model. Everything AI in the app goes through here:
 * contest reviews, "Jaanu's take", the daily plan note, and later the mentor, quizzes and mocks.
 *
 * Two providers, same prompts and schemas:
 *   - Claude (ANTHROPIC_API_KEY): model claude-opus-5-5
 *   - Gemini (GEMINI_API_KEY from Google AI Studio): model gemini-4-hydrogen by default
 * AI_PROVIDER=claude|gemini picks one; otherwise Claude is used if its key is set, else Gemini.
 * If a Claude call fails with an API error (key revoked, no credits, outage) and a Gemini key
 * exists, the call is retried on Gemini.
 *
 * Outputs are constrained with a JSON schema (zod) and validated before use.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const CLAUDE_MODEL = "claude-opus-5-5";
export const geminiModel = () => process.env.GEMINI_MODEL || "gemini-4-hydrogen";

export type AiProvider = "claude" | "gemini";

export class AiUnavailableError extends Error {}

const hasClaude = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
export const hasGemini = () => !!process.env.GEMINI_API_KEY;

/** Which provider runs AI calls, or null when no key is set. */
export function aiProvider(): AiProvider | null {
  const want = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (want === "gemini" && hasGemini()) return "gemini";
  if (want === "claude" && hasClaude()) return "claude";
  return hasClaude() ? "claude" : hasGemini() ? "gemini" : null;
}

export function aiEnabled(): boolean {
  return aiProvider() !== null;
}

export const AI_OFF_HINT = "Connect Gemini on the Connect AI page (/connect)";

/** Model id of the provider that will run the next call (for display). */
export function aiModel(): string {
  return aiProvider() === "gemini" ? geminiModel() : CLAUDE_MODEL;
}

// Single-user app: the model that answered the most recent call, so callers can store it with the result.
let lastModel = CLAUDE_MODEL;
export function lastAiModel(): string {
  return lastModel;
}

let claude: Anthropic | null = null;
let gemini: GoogleGenAI | null = null;
export function claudeClient(): Anthropic {
  claude ??= new Anthropic();
  return claude;
}
/** Forget cached clients, e.g. after a key was connected from the app. */
export function resetAiClients() {
  claude = null;
  gemini = null;
}
export function geminiClient(): GoogleGenAI {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return gemini;
}

const SENIOR_SYSTEM = `You are "Jaanu": an honest senior who cracked SDE placements at a top product company, now mentoring one junior (an Indian B.Tech student) through campus placement prep.

Voice:
- Reply in natural Hinglish (Hindi-English mix in Latin script), the way a senior talks to a junior. Technical terms stay in English.
- Direct and specific. No fake motivation, no generic advice ("practice more", "stay consistent") unless you attach a concrete number, topic or action.
- If they are slacking, say so plainly and say exactly what to change.
- Praise only what the data shows they actually did well.

Rules:
- Use ONLY the data given in the user message. Never invent problems solved, ratings or dates.
- If the data has gaps (listed under dataGaps or missing fields), say what you couldn't judge instead of guessing.
- Each "fix" must be doable within the next 1-7 days and measurable.`;

type Effort = "low" | "medium" | "high";

async function viaClaude<T extends z.ZodType>(
  schema: T,
  prompt: string,
  effort: Effort,
): Promise<unknown> {
  const res = await claudeClient().beta.messages.parse({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SENIOR_SYSTEM,
    output_config: { effort, format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal")
    throw new Error("The model declined this request.");
  if (res.stop_reason === "max_tokens")
    throw new Error("AI response was cut off (max_tokens).");
  lastModel = res.model ?? CLAUDE_MODEL;
  return res.parsed_output;
}

/** Readable message for a failed Gemini request (the SDK's error class isn't exported; it carries an HTTP status). */
export function geminiErrorMessage(e: unknown): string {
  const status =
    typeof e === "object" && e && "status" in e
      ? Number((e as { status: unknown }).status)
      : NaN;
  if (status === 401 || status === 403)
    return "Gemini rejected the API key. Check GEMINI_API_KEY (create one at aistudio.google.com).";
  if (status === 429)
    return "Gemini rate limit / free-tier quota hit. Try again in a minute (free tier has daily limits).";
  if (status === 400)
    return `Gemini rejected the request (400): ${(e as Error).message}`;
  if (Number.isFinite(status))
    return `Gemini API error ${status}: ${(e as Error).message}`;
  return `Gemini request failed: ${(e as Error)?.message ?? String(e)}`;
}

/** zod → plain JSON Schema for Gemini's response_format (without the $schema meta key). */
export function jsonSchemaFor(schema: z.ZodType): Record<string, unknown> {
  const js = { ...(z.toJSONSchema(schema) as Record<string, unknown>) };
  delete js.$schema;
  return js;
}

async function viaGemini<T extends z.ZodType>(
  schema: T,
  prompt: string,
  effort: Effort,
): Promise<unknown> {
  const model = geminiModel();
  let it;
  try {
    it = await geminiClient().interactions.create({
      model,
      system_instruction: SENIOR_SYSTEM,
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: jsonSchemaFor(schema),
      },
      generation_config: { thinking_level: effort },
      store: false,
    });
  } catch (e) {
    throw new Error(geminiErrorMessage(e));
  }
  if (it.status && it.status !== "completed")
    throw new Error(`Gemini did not finish (status: ${it.status}).`);
  const text = it.output_text;
  if (!text) throw new Error("Gemini returned an empty response.");
  lastModel = model;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Gemini's response was not valid JSON.");
  }
}

async function structured<T extends z.ZodType>(
  schema: T,
  prompt: string,
  effort: Effort = "medium",
): Promise<z.infer<T>> {
  const provider = aiProvider();
  if (!provider) throw new AiUnavailableError(`AI is off. ${AI_OFF_HINT}.`);
  let raw: unknown;
  if (provider === "claude") {
    try {
      raw = await viaClaude(schema, prompt, effort);
    } catch (e) {
      // Lost Claude access (bad key, no credits, outage)? Fall back to Gemini when it's configured.
      if (!hasGemini() || !(e instanceof Anthropic.APIError)) throw e;
      raw = await viaGemini(schema, prompt, effort);
    }
  } else raw = await viaGemini(schema, prompt, effort);
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new Error("AI response did not match the expected format.");
  return parsed.data;
}

// ───────────── Contest review ─────────────

export const ContestReview = z.object({
  headline: z
    .string()
    .describe("One blunt line summarizing the contest, Hinglish"),
  wentWell: z
    .array(z.string())
    .describe("0-3 things that actually went well, backed by data"),
  wentWrong: z
    .array(z.string())
    .describe("1-4 specific problems: speed, weak topic, silly WAs, TLE etc."),
  rootCause: z.enum([
    "speed",
    "weak_topic",
    "silly_mistakes",
    "complexity",
    "didnt_attempt",
    "mixed",
    "not_enough_data",
  ]),
  oneFix: z
    .string()
    .describe("Exactly one concrete change for the next contest"),
  upsolveOrder: z
    .array(z.string())
    .describe(
      "Unsolved problem labels in the order to upsolve, with a short why",
    ),
});
export type ContestReview = z.infer<typeof ContestReview>;

export function reviewContest(analysis: unknown, profile: unknown) {
  return structured(
    ContestReview,
    `Write my post-contest review.\n\n<profile>\n${JSON.stringify(profile)}\n</profile>\n\n<contest_analysis>\n${JSON.stringify(analysis)}\n</contest_analysis>`,
    "medium",
  );
}

// ───────────── Dashboard: Jaanu's take ─────────────

export const ProgressTake = z.object({
  verdict: z.string().describe("2-3 sentence honest overall verdict, Hinglish"),
  amazonOnTrack: z.enum([
    "on_track",
    "borderline",
    "off_track",
    "too_early_to_tell",
  ]),
  amazonReason: z
    .string()
    .describe("Why, with numbers (pace vs what's needed in the days left)"),
  wentWell: z.array(z.string()).max(3),
  problems: z
    .array(z.string())
    .max(4)
    .describe("What's going wrong, most important first"),
  thisWeek: z
    .array(z.string())
    .min(2)
    .max(4)
    .describe("Concrete, measurable actions for the next 7 days"),
  weakTopicsToAttack: z.array(z.string()).max(4),
});
export type ProgressTake = z.infer<typeof ProgressTake>;

export function progressTake(stats: unknown) {
  return structured(
    ProgressTake,
    `Here is my current prep data. Analyse me honestly: where I stand, whether Amazon is realistic at this pace, and what to do this week.\n\n<data>\n${JSON.stringify(stats)}\n</data>`,
    "high",
  );
}

// ───────── Daily plan note (after check-in) ─────────

export const PlanNote = z.object({
  yesterday: z.object({
    wentWell: z.array(z.string()).max(3),
    wentWrong: z.array(z.string()).max(3),
    oneFix: z.string().describe("One concrete fix for today, Hinglish"),
  }),
  whyThisPlan: z
    .string()
    .describe("2-3 sentences: why today's plan looks like this, Hinglish"),
  tips: z
    .array(
      z.object({
        itemIndex: z.number().int().describe("0-based index into plan.items"),
        tip: z
          .string()
          .describe(
            "one short tip: a pattern hint or what to focus on, never a full solution",
          ),
      }),
    )
    .max(4),
});
export type PlanNote = z.infer<typeof PlanNote>;

/** The plan itself is deterministic; this only explains it and reviews yesterday. */
export function planNote(context: unknown) {
  return structured(
    PlanNote,
    `Today's check-in and the plan the deterministic planner built. Do NOT change the plan. Review yesterday honestly, explain why today looks like this, and add at most 4 short tips for specific items (hints, not solutions).\n\n<context>\n${JSON.stringify(context)}\n</context>`,
    "low",
  );
}

// ───────── Weekly review (Sundays) ─────────

export const WeeklyReview = z.object({
  headline: z.string().describe("One honest line on the week, Hinglish"),
  vsRoadmap: z.string().describe("Progress vs this week's roadmap targets, with numbers"),
  amazonOnTrack: z.enum(["on_track", "borderline", "off_track", "too_early_to_tell"]),
  amazonReason: z.string().describe("Pace vs needed pace in the days left, with numbers; if unrealistic, the pace needed and the realistic tier"),
  wins: z.array(z.string()).max(3),
  slips: z.array(z.string()).max(4).describe("What slipped and why, from the data"),
  replan: z.string().describe("What the re-plan changed (from the roadmap diff) and why, in plain words; say 'no change' if none"),
  nextWeek: z.array(z.string()).min(2).max(4).describe("Concrete, measurable focus items for the coming week"),
});
export type WeeklyReview = z.infer<typeof WeeklyReview>;

export function weeklyReview(context: unknown) {
  return structured(
    WeeklyReview,
    `It's my Sunday review. Compare this week against the roadmap, say whether Amazon is on track, explain the re-plan diff, and set next week's focus.\n\n<context>\n${JSON.stringify(context)}\n</context>`,
    "high",
  );
}

// ───────── Concept quizzes ─────────

export const QuizGen = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(["MCQ", "SHORT"]),
        question: z.string(),
        options: z.array(z.string()).describe("MCQ: exactly 4 options. SHORT: empty array."),
        answerIndex: z.number().int().describe("MCQ: index (0-3) of the single correct option. SHORT: -1."),
        modelAnswer: z.string().describe("SHORT: the answer an interviewer wants in 2-4 sentences. MCQ: the correct option text."),
        explanation: z.string().describe("Why the answer is right and the common wrong belief, 1-3 sentences"),
      }),
    )
    .describe("Questions in the order to ask them"),
});
export type QuizGen = z.infer<typeof QuizGen>;

export function generateQuiz(input: { subject: string; label: string; count: { mcq: number; short: number }; focus: string[]; avoid: string[]; barberbook?: unknown }) {
  return structured(
    QuizGen,
    `Write a placement-interview concept quiz on ${input.label} for an Indian B.Tech student preparing for SDE roles (Amazon and other product companies, banks/fintech).
Exactly ${input.count.mcq} MCQ and ${input.count.short} SHORT questions.
- Interview level: the questions an interviewer or OA actually asks, not trivia. Mix definition, "why/when", compare-and-contrast and small applied scenarios (e.g. a query to predict, a deadlock to spot).
- MCQs: exactly one correct option; plausible distractors based on common misconceptions; don't make the correct one the longest.
- SHORT: answerable in 2-4 sentences.
- Write in English (technical).
${input.focus.length ? `Focus on: ${input.focus.join("; ")}.` : ""}
${input.avoid.length ? `Do not repeat these questions already asked:\n${input.avoid.slice(0, 60).map((q) => `- ${q}`).join("\n")}` : ""}
${input.barberbook ? `This quiz is about the student's own project, BarberBook. Ask how it works and why it was built that way (data model, concurrency, APIs, failure cases), as an interviewer probing the resume would. Project details:\n${JSON.stringify(input.barberbook)}` : ""}`,
    "low",
  );
}

export const ShortGrades = z.object({
  grades: z.array(
    z.object({
      index: z.number().int(),
      result: z.enum(["RIGHT", "PARTIAL", "WRONG"]),
      feedback: z.string().describe("What was missing or wrong, and the key point to remember; 1-2 sentences, Hinglish ok"),
    }),
  ),
});
export type ShortGrades = z.infer<typeof ShortGrades>;

export function gradeShortAnswers(items: { index: number; question: string; modelAnswer: string; answer: string }[]) {
  return structured(
    ShortGrades,
    `Grade these short interview answers against the model answers like a fair interviewer.
RIGHT = the key idea is there (wording doesn't matter). PARTIAL = on the right track but missing a key point or has a minor error. WRONG = wrong, empty or off-topic.
Return one grade per index.\n\n${JSON.stringify(items)}`,
    "low",
  );
}

// ───────── Mock interview scorecard ─────────

const score = z.number().int().nullable().describe("1-5, or null if this round didn't test it");
export const MockScorecard = z.object({
  problemSolving: score,
  communication: score,
  codeQuality: score,
  csDepth: score,
  verdict: z.enum(["strong_hire", "hire", "lean_hire", "lean_no_hire", "no_hire"]),
  summary: z.string().describe("2-3 honest sentences, like an interviewer's debrief note"),
  strengths: z.array(z.string()).max(3),
  fixes: z.array(z.string()).min(1).max(4).describe("Specific: point at a moment in the transcript and say what to do instead"),
  answerNotes: z.string().describe("Now that it's over: the intended solution / ideal answers in brief (approach + complexity for DSA, key points for viva/LLD/behavioural)"),
  followUp: z.object({
    title: z.string().describe("One concrete task, doable in 30-90 min, e.g. 'Solve X on LeetCode and write a notebook note on the pattern'"),
    detail: z.string(),
    minutes: z.number().int(),
  }),
});
export type MockScorecard = z.infer<typeof MockScorecard>;

export function mockScorecard(round: string, setup: unknown, transcript: string) {
  return structured(
    MockScorecard,
    `You interviewed an Indian B.Tech student in a mock ${round}. Write the scorecard a fair, demanding interviewer at a top product company would write.
Score 1-5 (1 = poor, 3 = borderline, 4 = hire bar, 5 = exceptional). Score only what the round actually tested; null otherwise (code quality needs code; CS depth needs technical questions).
Calibrate: needing several hints, no complexity analysis, or not testing their code caps problem solving at 3. Vague "we did" answers without personal actions or results cap behavioural communication at 3. An unfinished interview (the transcript stops early) is scored on what's there and said so in the summary.
Fixes and the follow-up must be specific to this transcript. The feedback may use light Hinglish.

<setup>\n${JSON.stringify(setup)}\n</setup>\n<transcript>\n${transcript}\n</transcript>`,
    "high",
  );
}

// ───────── Resume review ─────────

export const ResumeReview = z.object({
  summary: z.string().describe("2-3 sentences: how this resume reads to a campus recruiter for SDE roles"),
  bulletFixes: z
    .array(z.object({ line: z.string().describe("the original line, verbatim"), issue: z.string(), rewrite: z.string().describe("a better line that claims nothing beyond the facts given") }))
    .max(8),
  risky: z.array(z.string()).max(6).describe("Claims an interviewer will probe that the candidate can't yet back, per the milestone statuses"),
  missing: z.array(z.string()).max(5).describe("Things worth adding that are true per the data"),
});
export type ResumeReview = z.infer<typeof ResumeReview>;

export function reviewResume(resume: string, facts: unknown) {
  return structured(
    ResumeReview,
    `Review this campus-placement resume of an Indian B.Tech student targeting SDE roles (Amazon first; Microsoft, Atlassian, fintech like Arcesium/Morgan Stanley, startups).
Hard rule: never suggest a rewrite that claims more than the facts support. A milestone that isn't VERIFIED must not get a stronger claim; if it's on the resume but NOT_STARTED, the honest fix is to remove it or mark it as in progress. Numbers must come from the facts or the resume, never invented.
Look for: weak verbs, vague bullets, missing impact, formatting issues visible in plain text, and order of sections for a fresher.

<facts>\n${JSON.stringify(facts)}\n</facts>\n<resume>\n${resume.slice(0, 12000)}\n</resume>`,
    "medium",
  );
}
