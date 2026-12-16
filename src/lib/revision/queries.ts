import { connection } from "next/server";
import { db } from "@/lib/db";

/** End of today in IST. */
export function endOfTodayIst(now = new Date()): Date {
  const ymd = new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  return new Date(`${ymd}T23:59:59.999+05:30`);
}

export interface StepRevision {
  stepId: number;
  order: number;
  title: string;
  total: number;
  solved: number;
  revised: number;
  neverRevised: { id: number; title: string }[];
  due: number;
  unseen: number;
  lastTest: { score: number | null; at: string } | null;
}

export interface QueueItem {
  id: number;
  title: string;
  step: string;
  subStep: string;
  reason: "due" | "never_revised";
  dueSince: string | null;
  leetcodeUrl: string | null;
  tufUrl: string | null;
  articleUrl: string | null;
  videoUrl: string | null;
  lastResult: string | null;
}

const isRevised = (p: { revisionCount: number; status: string } | null) => !!p && (p.revisionCount > 0 || p.status === "REVISED" || p.status === "MASTERED");

export async function getRevisionState() {
  await connection();
  const eod = endOfTodayIst();
  const [steps, problems, tests, firstAttempt, attempts7] = await Promise.all([
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } }),
    db.problem.findMany({
      where: { source: "A2Z", kind: "PRACTICE" },
      orderBy: { order: "asc" },
      include: { progress: true, subStep: { select: { title: true } }, step: { select: { title: true } }, revisions: { orderBy: { at: "desc" }, take: 1 } },
    }),
    db.stepTest.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } }),
    db.revisionAttempt.findFirst({ orderBy: { at: "asc" } }),
    db.revisionAttempt.groupBy({ by: ["result"], where: { at: { gte: new Date(Date.now() - 7 * 86400e3) } }, _count: true }),
  ]);

  const byStep: StepRevision[] = steps.map((s) => {
    const ps = problems.filter((p) => p.stepId === s.id);
    const solved = ps.filter((p) => p.progress && p.progress.status !== "NOT_STARTED");
    const t = tests.find((x) => x.stepId === s.id);
    return {
      stepId: s.id,
      order: s.order,
      title: s.title,
      total: ps.length,
      solved: solved.length,
      revised: solved.filter((p) => isRevised(p.progress)).length,
      neverRevised: solved.filter((p) => !isRevised(p.progress)).map((p) => ({ id: p.id, title: p.title })),
      due: ps.filter((p) => p.progress?.nextReviewAt && p.progress.nextReviewAt <= eod).length,
      unseen: ps.length - solved.length,
      lastTest: t ? { score: t.score, at: t.finishedAt!.toISOString() } : null,
    };
  });

  const toItem = (p: (typeof problems)[number], reason: QueueItem["reason"]): QueueItem => ({
    id: p.id,
    title: p.title,
    step: p.step?.title ?? "",
    subStep: p.subStep?.title ?? "",
    reason,
    dueSince: p.progress?.nextReviewAt?.toISOString() ?? null,
    leetcodeUrl: p.leetcodeUrl,
    tufUrl: p.tufUrl,
    articleUrl: p.articleUrl,
    videoUrl: p.videoUrl,
    lastResult: p.revisions[0]?.result ?? null,
  });

  const due = problems
    .filter((p) => p.progress?.nextReviewAt && p.progress.nextReviewAt <= eod)
    .sort((a, b) => a.progress!.nextReviewAt!.getTime() - b.progress!.nextReviewAt!.getTime())
    .map((p) => toItem(p, "due"));
  // Sprint order: step by step through the sheet.
  const never = problems.filter((p) => p.progress && p.progress.status !== "NOT_STARTED" && !isRevised(p.progress) && !due.some((d) => d.id === p.id)).map((p) => toItem(p, "never_revised"));

  const week = Object.fromEntries(attempts7.map((a) => [a.result, a._count])) as Record<string, number>;
  return {
    steps: byStep,
    queue: [...due, ...never],
    dueCount: due.length,
    neverCount: never.length,
    sprintStartedAt: firstAttempt?.at.toISOString() ?? null,
    last7: { RECALLED: week.RECALLED ?? 0, PARTIAL: week.PARTIAL ?? 0, FORGOT: week.FORGOT ?? 0 },
  };
}
