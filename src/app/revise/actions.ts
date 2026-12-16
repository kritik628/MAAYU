"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { addDays, nextAfterRevision } from "@/lib/srs";
import { autoTickToday } from "@/lib/planner/service";

const attemptSchema = z.object({
  problemId: z.number().int(),
  result: z.enum(["RECALLED", "PARTIAL", "FORGOT"]),
  approachText: z.string().max(5000).optional(),
  approachSeconds: z.number().int().min(0).max(86400).optional(),
  codeSeconds: z.number().int().min(0).max(86400).optional(),
});

export async function recordRevision(input: z.input<typeof attemptSchema>) {
  const a = attemptSchema.parse(input);
  const prog = await db.problemProgress.findUnique({ where: { problemId: a.problemId } });
  const next = nextAfterRevision({ srStage: prog?.nextReviewAt || (prog?.revisionCount ?? 0) > 0 ? (prog?.srStage ?? -1) : -1 }, a.result);
  const now = new Date();
  await db.$transaction([
    db.revisionAttempt.create({ data: a }),
    db.problemProgress.upsert({
      where: { problemId: a.problemId },
      create: {
        problemId: a.problemId,
        status: next.mastered ? "MASTERED" : "REVISED",
        solvedAt: now,
        revisionCount: 1,
        lastRevisedAt: now,
        srStage: next.srStage,
        nextReviewAt: addDays(now, next.days),
      },
      update: {
        status: next.mastered ? "MASTERED" : "REVISED",
        revisionCount: { increment: 1 },
        lastRevisedAt: now,
        srStage: next.srStage,
        nextReviewAt: addDays(now, next.days),
      },
    }),
  ]);
  await autoTickToday(db);
  revalidatePath("/revise");
  revalidatePath("/dsa");
  revalidatePath("/progress");
  revalidatePath("/");
  return { days: next.days };
}

const PER_DIFF: Record<string, number> = { Easy: 15, Medium: 25, Hard: 40, basic: 15, core: 25, pro: 40 };

export async function startStepTest(stepId: number) {
  const unseen = await db.problem.findMany({
    where: { stepId, source: "A2Z", kind: "PRACTICE", OR: [{ progress: null }, { progress: { status: "NOT_STARTED" } }] },
    orderBy: { order: "asc" },
  });
  if (!unseen.length) return { error: "No unseen problems left in this step. Your step test is the revision itself; use due reviews." };
  // Prefer Medium/core problems — the interview level — then fill with the rest.
  const rank = (p: (typeof unseen)[number]) => (p.lcDifficulty === "Medium" || p.difficulty === "core" ? 0 : p.lcDifficulty === "Hard" || p.difficulty === "pro" ? 1 : 2);
  const picked = [...unseen].sort((a, b) => rank(a) - rank(b) || a.order - b.order).slice(0, unseen.length >= 3 ? 3 : unseen.length);
  const minutes = picked.reduce((m, p) => m + (PER_DIFF[p.lcDifficulty ?? p.difficulty ?? "core"] ?? 25), 0);
  const t = await db.stepTest.create({ data: { stepId, problemIds: JSON.stringify(picked.map((p) => p.id)), minutes } });
  redirect(`/revise/test/${t.id}`);
}

const resultSchema = z.array(z.object({ problemId: z.number().int(), solved: z.boolean(), minutes: z.number().int().min(0).max(600).nullable() }));

export async function finishStepTest(testId: number, results: z.input<typeof resultSchema>) {
  const r = resultSchema.parse(results);
  const t = await db.stepTest.findUniqueOrThrow({ where: { id: testId } });
  if (t.finishedAt) return { error: "Test already submitted." };
  const ids: number[] = JSON.parse(t.problemIds);
  const valid = r.filter((x) => ids.includes(x.problemId));
  const score = valid.length ? valid.filter((x) => x.solved).length / ids.length : 0;
  const now = new Date();
  // Mixed tests can include problems solved long ago: keep their original solve date.
  const already = new Set((await db.problemProgress.findMany({ where: { problemId: { in: ids }, status: "SOLVED" }, select: { problemId: true } })).map((x) => x.problemId));
  await db.$transaction([
    db.stepTest.update({ where: { id: testId }, data: { finishedAt: now, resultsJson: JSON.stringify(valid), score } }),
    ...valid
      .filter((x) => x.solved && !already.has(x.problemId))
      .map((x) =>
        db.problemProgress.upsert({
          where: { problemId: x.problemId },
          create: { problemId: x.problemId, status: "SOLVED", solvedAt: now, solvedVia: "MANUAL", timeTakenMin: x.minutes },
          update: { status: "SOLVED", solvedAt: now, timeTakenMin: x.minutes },
        }),
      ),
  ]);
  revalidatePath("/revise");
  revalidatePath("/dsa");
  revalidatePath("/progress");
  revalidatePath("/tests");
  return { score };
}
