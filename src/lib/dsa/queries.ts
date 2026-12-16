import { connection } from "next/server";
import { db, parseJsonArray } from "@/lib/db";
import type { ProblemStatus, SelfRating } from "@/lib/enums";

export interface ProblemRow {
  id: number;
  slug: string;
  title: string;
  kind: "PRACTICE" | "LESSON";
  source: "A2Z" | "EXTRA";
  difficulty: string | null;
  lcDifficulty: string | null;
  isPremium: boolean;
  articleUrl: string | null;
  videoUrl: string | null;
  tufUrl: string | null;
  leetcodeUrl: string | null;
  otherUrl: string | null;
  tags: string[];
  /** Notebook notes linked to this problem (first one shown on the sheet). */
  notes: { id: number; title: string }[];
  status: ProblemStatus;
  selfRating: SelfRating | null;
  timeTakenMin: number | null;
  solvedAt: string | null; // YYYY-MM-DD
  revisionCount: number;
}

export interface SubStepView {
  id: number;
  title: string;
  problems: ProblemRow[];
}
export interface StepView {
  id: number;
  order: number;
  title: string;
  subSteps: SubStepView[];
}

const toDay = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d) : null;

function toRow(p: Awaited<ReturnType<typeof loadProblems>>[number]): ProblemRow {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    kind: p.kind as ProblemRow["kind"],
    source: p.source as ProblemRow["source"],
    difficulty: p.difficulty,
    lcDifficulty: p.lcDifficulty,
    isPremium: p.isPremium,
    articleUrl: p.articleUrl,
    videoUrl: p.videoUrl,
    tufUrl: p.tufUrl,
    leetcodeUrl: p.leetcodeUrl,
    otherUrl: p.otherUrl,
    tags: [...parseJsonArray(p.patternTags), ...parseJsonArray(p.topicTags)],
    notes: p.notes,
    status: (p.progress?.status ?? "NOT_STARTED") as ProblemStatus,
    selfRating: (p.progress?.selfRating ?? null) as SelfRating | null,
    timeTakenMin: p.progress?.timeTakenMin ?? null,
    solvedAt: toDay(p.progress?.solvedAt ?? null),
    revisionCount: p.progress?.revisionCount ?? 0,
  };
}

function loadProblems(source: "A2Z" | "EXTRA") {
  return db.problem.findMany({
    where: { source },
    orderBy: source === "A2Z" ? { order: "asc" } : { createdAt: "desc" },
    include: { progress: true, notes: { select: { id: true, title: true }, orderBy: { updatedAt: "desc" } } },
  });
}

export async function getSheet() {
  await connection(); // always read fresh from the DB at request time
  const [steps, a2z, extras] = await Promise.all([
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" }, include: { subSteps: { orderBy: { order: "asc" } } } }),
    loadProblems("A2Z"),
    loadProblems("EXTRA"),
  ]);
  const bySub = new Map<number, ProblemRow[]>();
  for (const p of a2z) {
    if (p.subStepId == null) continue;
    const list = bySub.get(p.subStepId) ?? [];
    list.push(toRow(p));
    bySub.set(p.subStepId, list);
  }
  const view: StepView[] = steps.map((s) => ({
    id: s.id,
    order: s.order,
    title: s.title,
    subSteps: s.subSteps.map((ss) => ({ id: ss.id, title: ss.title, problems: bySub.get(ss.id) ?? [] })),
  }));
  return { steps: view, extras: extras.map(toRow) };
}

/** Sheet-wide numbers (A2Z practice problems only; extras never count). */
export async function getSheetStats() {
  await connection();
  const where = { source: "A2Z", kind: "PRACTICE" } as const;
  const [total, solved, revised] = await Promise.all([
    db.problem.count({ where }),
    db.problem.count({ where: { ...where, progress: { status: { not: "NOT_STARTED" } } } }),
    db.problem.count({
      where: {
        ...where,
        OR: [{ progress: { revisionCount: { gt: 0 } } }, { progress: { status: { in: ["REVISED", "MASTERED"] } } }],
      },
    }),
  ]);
  return { total, solved, revised };
}
