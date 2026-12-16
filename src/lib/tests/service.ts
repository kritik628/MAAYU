/** Tests: concept quizzes, mixed revision tests, OA simulations. DB side. */
import type { PrismaClient } from "@prisma/client";
import { CS_SYLLABUS, DIAGNOSTIC_QUIZ } from "../../../data/phase3-data";
import { aiEnabled, generateQuiz, gradeShortAnswers } from "@/lib/ai/senior";
import { gradeMcq, qKey, quizNext, quizScore, type QuizResult } from "./quiz";
import { QUIZ_SUBJECTS } from "./cs";
import { APTITUDE, WORK_SIM, WORK_STYLE, pickFrom, type BankItem } from "./banks";
import { measureSpeed } from "@/lib/planner/speed-db";

// ───────── quiz bank ─────────

/** Idempotent: the diagnostic MCQs and BarberBook interview questions become quiz items, so quizzes work without AI. */
export async function seedQuizBank(db: PrismaClient) {
  const existing = new Set((await db.quizItem.findMany({ select: { question: true } })).map((x) => qKey(x.question)));
  const rows: Parameters<typeof db.quizItem.create>[0]["data"][] = [];
  for (const q of DIAGNOSTIC_QUIZ) {
    if (existing.has(qKey(q.q))) continue;
    rows.push({ subject: q.subject, kind: "MCQ", question: q.q, optionsJson: JSON.stringify(q.options), answer: String(q.answer), explanation: q.why, source: "DIAGNOSTIC" });
  }
  // BarberBook: only questions about milestones you've started; the rest join the bank as you build them.
  const bb = await db.interviewQuestion.findMany({ where: { topic: "BarberBook", inPool: true }, include: { milestone: { select: { status: true, acceptance: true, resumeClaim: true } } } });
  for (const q of bb) {
    if (existing.has(qKey(q.question))) continue;
    if (q.milestone && q.milestone.status === "NOT_STARTED") continue;
    const ref =
      q.answerNotes ??
      `No stored model answer: it's your own project. A strong answer (1) says what you built and where it lives in the code, (2) why that way over an alternative, (3) what breaks or edge cases exist and how you'd know.${q.milestone ? ` It backs the resume claim: "${q.milestone.resumeClaim.replace(/\.$/, "")}".` : ""}`;
    rows.push({ subject: "BARBERBOOK", kind: "SHORT", question: q.question, answer: ref, explanation: ref, source: "MILESTONE", milestoneId: q.milestoneId });
  }
  for (const r of rows) await db.quizItem.create({ data: r });
  return rows.length;
}

export interface QuizView {
  id: number;
  kind: "MCQ" | "SHORT";
  subject: string;
  question: string;
  options: string[] | null;
  inReview: boolean;
}

/** Build a quiz: questions due for review first, then new ones (AI-written, or from the bank when AI is off). */
export async function buildQuiz(db: PrismaClient, subject: string, now = new Date()): Promise<{ attemptId: number } | { error: string }> {
  await seedQuizBank(db);
  const review = subject === "REVIEW";
  if (!review && !QUIZ_SUBJECTS[subject]) return { error: "Unknown subject" };
  const due = await db.quizItem.findMany({
    where: { nextReviewAt: { lte: now }, ...(review ? {} : { subject }) },
    orderBy: { nextReviewAt: "asc" },
    take: review ? 10 : 4,
  });
  const ids = due.map((d) => d.id);
  if (review) {
    if (!ids.length) return { error: "Nothing due for review." };
  } else {
    const want = Math.max(3, 7 - ids.length);
    const fresh = await db.quizItem.findMany({ where: { subject, timesAsked: 0, id: { notIn: ids } }, orderBy: { id: "asc" }, take: want });
    ids.push(...fresh.map((f) => f.id));
    const missing = want - fresh.length;
    if (missing > 0 && aiEnabled()) {
      const created = await aiQuestions(db, subject, missing, now);
      ids.push(...created);
    }
    if (!ids.length) return { error: `No ${QUIZ_SUBJECTS[subject]} questions left in the bank. Add ANTHROPIC_API_KEY or GEMINI_API_KEY so Senior can write new ones.` };
  }
  const a = await db.quizAttempt.create({ data: { subject, itemIds: JSON.stringify(ids) } });
  return { attemptId: a.id };
}

async function aiQuestions(db: PrismaClient, subject: string, n: number, now: Date): Promise<number[]> {
  const past = await db.quizItem.findMany({ where: { subject }, select: { question: true, timesWrong: true }, orderBy: { id: "desc" }, take: 80 });
  const studied = new Set(
    (await db.planItem.findMany({ where: { kind: "CS", status: "DONE", topic: { startsWith: `CS:${subject}:` } }, select: { topic: true } })).map((x) => x.topic!.split(":")[2]),
  );
  const syllabus = CS_SYLLABUS.filter((s) => s.subject === subject);
  const focus = (studied.size ? syllabus.filter((s) => studied.has(s.key)) : syllabus).map((s) => s.title);
  const weak = past.filter((p) => p.timesWrong > 0).slice(0, 5).map((p) => `the idea behind "${p.question}" (got it wrong before)`);
  let barberbook: unknown;
  if (subject === "BARBERBOOK") {
    const ms = await db.milestone.findMany({ orderBy: { sortOrder: "asc" }, select: { title: true, resumeClaim: true, status: true, evidenceNote: true } });
    barberbook = ms.filter((m) => m.status !== "NOT_STARTED").length ? ms.filter((m) => m.status !== "NOT_STARTED") : ms;
  }
  const short = n >= 5 ? 2 : 1;
  const gen = await generateQuiz({ subject, label: QUIZ_SUBJECTS[subject], count: { mcq: n - short, short }, focus: [...focus, ...weak], avoid: past.map((p) => p.question), barberbook });
  const seen = new Set(past.map((p) => qKey(p.question)));
  const out: number[] = [];
  for (const it of gen.items) {
    if (seen.has(qKey(it.question))) continue;
    const mcq = it.kind === "MCQ";
    if (mcq && (it.options.length < 2 || it.answerIndex < 0 || it.answerIndex >= it.options.length)) continue; // malformed: drop
    seen.add(qKey(it.question));
    const row = await db.quizItem.create({
      data: { subject, kind: it.kind, question: it.question, optionsJson: mcq ? JSON.stringify(it.options) : null, answer: mcq ? String(it.answerIndex) : it.modelAnswer, explanation: it.explanation, source: "AI", createdAt: now },
    });
    out.push(row.id);
  }
  return out;
}

export async function quizForAttempt(db: PrismaClient, attemptId: number) {
  const a = await db.quizAttempt.findUnique({ where: { id: attemptId } });
  if (!a) return null;
  const ids: number[] = JSON.parse(a.itemIds);
  const items = await db.quizItem.findMany({ where: { id: { in: ids } } });
  const ordered = ids.map((i) => items.find((x) => x.id === i)).filter((x) => !!x);
  return { attempt: a, items: ordered };
}

export interface GradedItem {
  itemId: number;
  result: QuizResult;
  given: string;
  feedback: string;
  correct: string;
  explanation: string;
  nextReviewAt: string | null;
}

/**
 * Grade a quiz. MCQs: deterministic. Short answers: AI when available, else the self-grade sent from the page.
 * Every wrong or partial answer goes into spaced repetition.
 */
export async function gradeQuiz(db: PrismaClient, attemptId: number, answers: Record<string, string>, selfGrades: Record<string, QuizResult>, now = new Date()) {
  const q = await quizForAttempt(db, attemptId);
  if (!q) return { error: "Quiz not found" };
  if (q.attempt.finishedAt) return { error: "Already submitted" };
  const shortItems = q.items.filter((i) => i.kind === "SHORT");
  const aiGrades = new Map<number, { result: QuizResult; feedback: string }>();
  if (shortItems.length && aiEnabled()) {
    const toGrade = shortItems.filter((i) => (answers[i.id] ?? "").trim());
    if (toGrade.length) {
      const g = await gradeShortAnswers(toGrade.map((i) => ({ index: i.id, question: i.question, modelAnswer: i.answer, answer: answers[i.id].slice(0, 3000) })));
      for (const x of g.grades) aiGrades.set(x.index, { result: x.result, feedback: x.feedback });
    }
  }
  const graded: GradedItem[] = [];
  for (const it of q.items) {
    const given = (answers[it.id] ?? "").trim();
    let result: QuizResult;
    let feedback = "";
    let correct = it.answer;
    if (it.kind === "MCQ") {
      result = gradeMcq(it.answer, given);
      const opts: string[] = JSON.parse(it.optionsJson ?? "[]");
      correct = opts[Number(it.answer)] ?? it.answer;
    } else if (!given) {
      result = "WRONG";
      feedback = "No answer.";
    } else if (aiGrades.has(it.id)) {
      ({ result, feedback } = aiGrades.get(it.id)!);
    } else {
      result = selfGrades[it.id] ?? "WRONG";
      feedback = selfGrades[it.id] ? "Self-graded." : "Not graded: counted as wrong.";
    }
    const next = quizNext({ srStage: it.srStage, nextReviewAt: it.nextReviewAt }, result, now);
    await db.quizItem.update({
      where: { id: it.id },
      data: { timesAsked: { increment: 1 }, timesWrong: { increment: result === "WRONG" ? 1 : 0 }, lastResult: result, srStage: next.srStage, nextReviewAt: next.nextReviewAt },
    });
    graded.push({ itemId: it.id, result, given, feedback, correct, explanation: it.explanation, nextReviewAt: next.nextReviewAt?.toISOString() ?? null });
  }
  const score = quizScore(graded.map((g) => g.result));
  await db.quizAttempt.update({ where: { id: attemptId }, data: { finishedAt: now, answersJson: JSON.stringify(answers), gradingJson: JSON.stringify(graded), score } });
  return { score, graded };
}

// ───────── mixed revision test ─────────

const PER_DIFF: Record<string, number> = { Easy: 15, Medium: 25, Hard: 40, basic: 15, core: 25, pro: 40 };
type Diff = { lcDifficulty: string | null; difficulty: string | null };
const isMedium = (p: Diff) => p.lcDifficulty === "Medium" || (!p.lcDifficulty && p.difficulty === "core");
const isHard = (p: Diff) => p.lcDifficulty === "Hard" || (!p.lcDifficulty && p.difficulty === "pro");

/**
 * Every 2 weeks: 3 problems across the topics covered so far, weighted to weak ones.
 * Prefers unseen problems in covered steps; falls back to solved ones not touched in 3 weeks.
 */
export async function pickMixedProblems(db: PrismaClient, count: number, now = new Date(), seed = 1, opts: { interviewLevelOnly?: boolean } = {}) {
  const [steps, speed] = await Promise.all([
    db.sheetStep.findMany({
      where: { sheet: "A2Z" },
      include: { problems: { where: { source: "A2Z", kind: "PRACTICE" }, include: { progress: true } } },
    }),
    measureSpeed(db),
  ]);
  const covered = steps.filter((s) => s.problems.some((p) => p.progress?.status === "SOLVED"));
  if (!covered.length) return [];
  const weight = (title: string) => {
    const m = speed.find((x) => x.step === title);
    return m?.strength === "WEAK" ? 3 : m?.strength === "STRONG" ? 0.5 : 1;
  };
  const old = now.getTime() - 21 * 86400e3;
  type P = (typeof covered)[number]["problems"][number];
  const pool: { p: P; w: number }[] = [];
  for (const s of covered) {
    for (const p of s.problems) {
      const unseen = !p.progress || p.progress.status === "NOT_STARTED";
      const stale = p.progress?.status === "SOLVED" && (p.progress.lastRevisedAt ?? p.progress.solvedAt ?? new Date(0)).getTime() < old;
      if (!unseen && !stale) continue;
      if (opts.interviewLevelOnly && !(isMedium(p) || isHard(p))) continue;
      pool.push({ p, w: weight(s.title) * (unseen ? 1.5 : 1) * (isMedium(p) ? 1.5 : 1) });
    }
  }
  // Weighted pick without replacement, deterministic per seed; at most 2 from one step.
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  const picked: P[] = [];
  const perStep = new Map<number | null, number>();
  while (picked.length < count && pool.length) {
    const total = pool.reduce((a, c) => a + c.w, 0);
    let r = rnd() * total;
    let i = 0;
    while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
    const [{ p }] = pool.splice(i, 1);
    if ((perStep.get(p.stepId) ?? 0) >= 2) continue;
    perStep.set(p.stepId, (perStep.get(p.stepId) ?? 0) + 1);
    picked.push(p);
  }
  return picked;
}

export async function createMixedTest(db: PrismaClient, now = new Date()) {
  const n = await db.stepTest.count({ where: { kind: "MIXED" } });
  const picked = await pickMixedProblems(db, 3, now, n + 1);
  if (!picked.length) return { error: "Solve some problems first: a mixed test covers topics you've already done." };
  const minutes = picked.reduce((m, p) => m + (PER_DIFF[p.lcDifficulty ?? p.difficulty ?? "core"] ?? 25), 0);
  const t = await db.stepTest.create({ data: { kind: "MIXED", stepId: null, problemIds: JSON.stringify(picked.map((p) => p.id)), minutes } });
  return { id: t.id };
}

// ───────── OA simulations ─────────

export const OA_FORMATS = {
  AMAZON: {
    label: "Amazon-style OA",
    dsa: 2,
    dsaMinutes: 70,
    sections: [
      { key: "workstyle", label: "Work style", minutes: 15, bank: WORK_STYLE, n: 10 },
      { key: "worksim", label: "Work simulation", minutes: 20, bank: WORK_SIM, n: 6 },
    ],
    note: "2 coding problems (~70 min), then a work-style survey and a short work simulation. Recent reports put coding at 70–90 min; check your invite email for your exact format.",
  },
  FINTECH: {
    label: "Bank / fintech OA",
    dsa: 2,
    dsaMinutes: 60,
    sections: [
      { key: "cs", label: "CS fundamentals", minutes: 15, bank: [] as BankItem[], n: 10 },
      { key: "aptitude", label: "Aptitude", minutes: 20, bank: APTITUDE, n: 10 },
    ],
    note: "DSA + CS MCQs (OOPs, DBMS, OS, CN) + quant/logical aptitude. Formats vary by company (HackerRank, Mettl, AMCAT); ask Senior to check a specific company.",
  },
} as const;
export type OaKind = keyof typeof OA_FORMATS;

export interface OaSection {
  key: string;
  label: string;
  minutes: number;
  items: BankItem[];
}

export async function createOaSim(db: PrismaClient, kind: OaKind, now = new Date()) {
  const f = OA_FORMATS[kind];
  const n = await db.oaSim.count();
  const seed = n + 1;
  // OA problems are interview level (LeetCode Medium/Hard), from topics you've covered.
  let problems = await pickMixedProblems(db, f.dsa, now, seed + 100, { interviewLevelOnly: true });
  if (problems.length < f.dsa) problems = [...problems, ...(await pickMixedProblems(db, f.dsa - problems.length, now, seed + 200)).filter((p) => !problems.some((q) => q.id === p.id))];
  if (!problems.length) return { error: "Solve some problems first: OA problems come from topics you've covered." };
  const sections: OaSection[] = [];
  for (const s of f.sections) {
    let items: BankItem[];
    if (s.key === "cs") {
      await seedQuizBank(db);
      const mcqs = await db.quizItem.findMany({ where: { kind: "MCQ", subject: { in: ["OOPS", "DBMS", "OS", "CN", "SQL"] } } });
      items = pickFrom(
        mcqs.map((m) => ({ id: `q${m.id}`, q: m.question, options: JSON.parse(m.optionsJson ?? "[]") as string[], answer: Number(m.answer), why: m.explanation })),
        s.n,
        seed,
      );
    } else items = pickFrom([...s.bank], s.n, seed);
    sections.push({ key: s.key, label: s.label, minutes: s.minutes, items: items.map((it, k) => shuffleOptions(it, seed * 31 + k)) });
  }
  const minutes = f.dsaMinutes + sections.reduce((a, s) => a + s.minutes, 0);
  const sim = await db.oaSim.create({ data: { kind, minutes, problemIds: JSON.stringify(problems.map((p) => p.id)), sectionsJson: JSON.stringify(sections) } });
  return { id: sim.id };
}

/** Shuffle an item's options (deterministically) so the right answer's position carries no signal. */
export function shuffleOptions(it: BankItem, seed: number): BankItem {
  const order = pickFrom(it.options.map((_, i) => i), it.options.length, seed);
  return { ...it, options: order.map((i) => it.options[i]), answer: order.indexOf(it.answer) };
}

export type OaProblemResult = { problemId: number; result: "SOLVED" | "PARTIAL" | "NOT"; minutes: number | null };

/** Score: DSA 60% (partial = half), sections 40% split evenly. Amazon screens heavily on coding, so a zero there caps the total. */
export function scoreOa(problems: OaProblemResult[], sections: { key: string; right: number; total: number }[]) {
  const dsa = problems.length ? problems.reduce((a, p) => a + (p.result === "SOLVED" ? 1 : p.result === "PARTIAL" ? 0.5 : 0), 0) / problems.length : 0;
  const sec = sections.length ? sections.reduce((a, s) => a + (s.total ? s.right / s.total : 0), 0) / sections.length : 0;
  const score = sections.length ? 0.6 * dsa + 0.4 * sec : dsa;
  return { dsa, sections: sec, score: dsa === 0 ? Math.min(score, 0.3) : score };
}

export async function finishOaSim(db: PrismaClient, id: number, problems: OaProblemResult[], answers: Record<string, string>, now = new Date()) {
  const sim = await db.oaSim.findUnique({ where: { id } });
  if (!sim) return { error: "Not found" };
  if (sim.finishedAt) return { error: "Already submitted" };
  const ids: number[] = JSON.parse(sim.problemIds);
  const valid = problems.filter((p) => ids.includes(p.problemId));
  const sections: OaSection[] = JSON.parse(sim.sectionsJson);
  const secResults = sections.map((s) => ({
    key: s.key,
    label: s.label,
    total: s.items.length,
    right: s.items.filter((it) => answers[`${s.key}:${it.id}`] !== undefined && Number(answers[`${s.key}:${it.id}`]) === it.answer).length,
  }));
  const sc = scoreOa(valid, secResults);
  await db.oaSim.update({
    where: { id },
    data: { finishedAt: now, answersJson: JSON.stringify(answers), resultsJson: JSON.stringify({ problems: valid, sections: secResults, dsa: sc.dsa, sectionScore: sc.sections }), score: sc.score },
  });
  // Solved OA problems count as solved on the sheet, unless already solved (keep the original solve date).
  const already = new Set((await db.problemProgress.findMany({ where: { problemId: { in: ids }, status: "SOLVED" }, select: { problemId: true } })).map((x) => x.problemId));
  for (const p of valid.filter((p) => p.result === "SOLVED" && !already.has(p.problemId))) {
    await db.problemProgress.upsert({
      where: { problemId: p.problemId },
      create: { problemId: p.problemId, status: "SOLVED", solvedAt: now, solvedVia: "MANUAL", timeTakenMin: p.minutes },
      update: { status: "SOLVED", solvedAt: now, timeTakenMin: p.minutes },
    });
  }
  return { score: sc.score };
}
