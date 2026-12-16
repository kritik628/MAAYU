import type { PrismaClient } from "@prisma/client";
import { parseJsonArray } from "@/lib/db";
import { csScores, QUIZ_SUBJECTS } from "@/lib/tests/cs";
import { pickMixedProblems } from "@/lib/tests/service";
import { interviewerSystem, type MockSetup } from "@/lib/ai/mock";
import { lastAiModel, mockScorecard, type MockScorecard } from "@/lib/ai/senior";
import { CORE_LPS, HR_QUESTIONS, LEADERSHIP_PRINCIPLES, LLD_PROMPTS, MOCK_KINDS, overallScore, type MockKind, type Scores } from "./core";

export async function buildSetup(db: PrismaClient, kind: MockKind, companyId: number | null, now = new Date()): Promise<MockSetup> {
  const [profile, company, past] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 }, select: { language: true } }),
    companyId ? db.targetCompany.findUnique({ where: { id: companyId } }) : null,
    db.mockInterview.count({ where: { kind } }),
  ]);
  const setup: MockSetup = {
    kind,
    minutes: MOCK_KINDS[kind].minutes,
    language: profile?.language ?? "C++",
    company: company ? { name: company.name, tier: company.tier, process: company.processNotes } : null,
  };

  if (kind === "DSA") {
    // A LeetCode Medium/Hard from a step you've covered (unseen or not revised in 3 weeks), weak steps more likely.
    const picks = await pickMixedProblems(db, 8, now, past + 500, { interviewLevelOnly: true });
    let p = picks.find((x) => x.leetcodeUrl && (x.lcDifficulty === "Medium" || x.lcDifficulty === "Hard")) ?? picks.find((x) => x.leetcodeUrl);
    p ??= (await db.problem.findFirst({
      where: { source: "A2Z", kind: "PRACTICE", lcDifficulty: "Medium", leetcodeUrl: { not: null }, OR: [{ progress: null }, { progress: { status: "NOT_STARTED" } }] },
      orderBy: [{ step: { order: "asc" } }, { order: "asc" }],
      include: { progress: true },
    }))!;
    const step = p?.stepId ? await db.sheetStep.findUnique({ where: { id: p.stepId }, select: { title: true } }) : null;
    setup.problem = p ? { title: p.title, url: p.leetcodeUrl ?? p.tufUrl, difficulty: p.lcDifficulty ?? p.difficulty, step: step?.title ?? null } : { title: "Two Sum", url: null, difficulty: "Easy", step: null };
  }

  if (kind === "CS") {
    const cs = await csScores(db);
    setup.csFocus = ["OOPS", "DBMS", "OS", "CN", "SQL"]
      .map((k) => ({ subject: QUIZ_SUBJECTS[k], v: cs[k] }))
      .sort((a, b) => (a.v ?? 0.5) - (b.v ?? 0.5))
      .map((x) => ({ subject: x.subject, accuracy: x.v == null ? "not measured" : `${Math.round(x.v * 100)}%` }));
    setup.csMissed = (await db.quizItem.findMany({ where: { timesWrong: { gt: 0 }, subject: { not: "BARBERBOOK" } }, orderBy: { id: "desc" }, take: 6, select: { question: true } })).map((q) => q.question);
  }

  if (kind === "PROJECT") {
    const ms = await db.milestone.findMany({ orderBy: { sortOrder: "asc" }, include: { questions: { where: { inPool: true }, select: { question: true } } } });
    setup.project = ms.map((m) => ({ milestone: m.title, claim: m.resumeClaim, status: m.status }));
    // Questions from started milestones first, then the rest; rotate between mocks.
    const pool = [...ms.filter((m) => m.status !== "NOT_STARTED"), ...ms.filter((m) => m.status === "NOT_STARTED")].flatMap((m) => m.questions.map((q) => q.question));
    const off = pool.length ? (past * 5) % pool.length : 0;
    setup.questionPool = [...pool.slice(off), ...pool.slice(0, off)].slice(0, 14);
  }

  if (kind === "BEHAVIORAL") {
    const stories = await db.starStory.findMany({ orderBy: { updatedAt: "desc" } });
    setup.stories = stories.map((s) => ({ title: s.title, principles: parseJsonArray(s.principles).map((k) => LEADERSHIP_PRINCIPLES.find((p) => p.key === k)?.name ?? k) }));
    const covered = new Set(stories.flatMap((s) => parseJsonArray(s.principles)));
    setup.missingLps = CORE_LPS.filter((k) => !covered.has(k)).map((k) => LEADERSHIP_PRINCIPLES.find((p) => p.key === k)!.name);
  }

  if (kind === "LLD") setup.lldPrompt = LLD_PROMPTS[past % LLD_PROMPTS.length];

  if (kind === "HR") {
    const answered = new Set((await db.hrAnswer.findMany({ where: { answer: { not: "" } }, select: { key: true } })).map((a) => a.key));
    setup.hr = HR_QUESTIONS.map((h) => ({ q: h.q, prepared: answered.has(h.key) }));
  }
  return setup;
}

export async function createMock(db: PrismaClient, kind: MockKind, companyId: number | null) {
  const setup = await buildSetup(db, kind, companyId);
  const m = await db.mockInterview.create({
    data: { kind, companyId, minutes: setup.minutes, setupJson: JSON.stringify({ setup, system: interviewerSystem(setup) }) },
  });
  return m.id;
}

export function transcriptOf(messages: { role: string; text: string; hidden: boolean }[]) {
  return messages
    .filter((m) => !m.hidden)
    .map((m) => `${m.role === "USER" ? "Candidate" : "Interviewer"}: ${m.text}`)
    .join("\n\n");
}

/** End an AI mock: scorecard, overall score, a follow-up task for the planner. */
export async function finishMock(db: PrismaClient, id: number, now = new Date()) {
  const m = await db.mockInterview.findUnique({ where: { id }, include: { messages: { orderBy: { id: "asc" } } } });
  if (!m) return { error: "Mock not found" };
  if (m.status === "DONE") return { error: "Already scored" };
  const candidateTurns = m.messages.filter((x) => x.role === "USER" && !x.hidden).length;
  if (candidateTurns < 2) {
    await db.mockInterview.update({ where: { id }, data: { status: "ABANDONED", finishedAt: now } });
    return { abandoned: true };
  }
  const { setup } = JSON.parse(m.setupJson) as { setup: MockSetup };
  const card = await mockScorecard(MOCK_KINDS[m.kind as MockKind].label, setup, transcriptOf(m.messages));
  await saveScorecard(db, m.id, m.kind as MockKind, card, lastAiModel(), now);
  return { ok: true };
}

async function saveScorecard(db: PrismaClient, mockId: number, kind: MockKind, card: MockScorecard, model: string | null, now: Date) {
  const clamp = (v: number | null) => (v == null ? null : Math.max(1, Math.min(5, Math.round(v))));
  const scores: Scores = { problemSolving: clamp(card.problemSolving), communication: clamp(card.communication), codeQuality: clamp(card.codeQuality), csDepth: clamp(card.csDepth) };
  const clean = { ...card, ...scores };
  await db.$transaction([
    db.mockInterview.update({ where: { id: mockId }, data: { status: "DONE", finishedAt: now, scorecardJson: JSON.stringify(clean), overall: overallScore(kind, scores), model } }),
    db.followUp.create({ data: { mockId, title: card.followUp.title.slice(0, 200), detail: card.followUp.detail.slice(0, 1000), minutes: Math.max(15, Math.min(120, card.followUp.minutes || 45)) } }),
  ]);
}

export interface HumanMockInput {
  kind: MockKind;
  interviewer: string;
  companyId: number | null;
  scores: Scores;
  notes: string;
  followUp: string;
  at: Date;
}

/** A mock with a real person: you fill in the scorecard yourself. */
export async function logHumanMock(db: PrismaClient, h: HumanMockInput) {
  const card = {
    ...h.scores,
    verdict: null,
    summary: h.notes,
    strengths: [],
    fixes: [],
    answerNotes: "",
    followUp: h.followUp ? { title: h.followUp, detail: "", minutes: 45 } : null,
  };
  const m = await db.mockInterview.create({
    data: {
      kind: h.kind,
      mode: "HUMAN",
      companyId: h.companyId,
      setupJson: JSON.stringify({ setup: { kind: h.kind } }),
      minutes: MOCK_KINDS[h.kind].minutes,
      status: "DONE",
      startedAt: h.at,
      finishedAt: h.at,
      interviewer: h.interviewer || null,
      notes: h.notes || null,
      scorecardJson: JSON.stringify(card),
      overall: overallScore(h.kind, h.scores),
    },
  });
  if (h.followUp) await db.followUp.create({ data: { mockId: m.id, title: h.followUp.slice(0, 200), minutes: 45 } });
  return m.id;
}

/** For readiness and the mentor: mean of the last 4 scored mocks, and per-dimension means. */
export async function mockStats(db: PrismaClient) {
  const recent = await db.mockInterview.findMany({ where: { status: "DONE", overall: { not: null } }, orderBy: { finishedAt: "desc" }, take: 4 });
  const humans = await db.mockInterview.count({ where: { status: "DONE", mode: "HUMAN" } });
  const total = await db.mockInterview.count({ where: { status: "DONE" } });
  const dims: Record<string, number[]> = {};
  for (const r of recent) {
    const c = JSON.parse(r.scorecardJson ?? "{}") as Record<string, number | null>;
    for (const d of ["problemSolving", "communication", "codeQuality", "csDepth"]) if (typeof c[d] === "number") (dims[d] ??= []).push(c[d] as number);
  }
  return {
    recent: recent.length ? recent.reduce((a, r) => a + (r.overall ?? 0), 0) / recent.length : null,
    count: recent.length,
    total,
    humans,
    dims: Object.fromEntries(Object.entries(dims).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length])),
  };
}
