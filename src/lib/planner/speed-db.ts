import type { PrismaClient } from "@prisma/client";
import { learningSpeed, type RevisionEvidence, type SolveEvidence, type TestEvidence } from "./speed";
import type { Level } from "./roadmap";

const levelOf = (p: { lcDifficulty: string | null; difficulty: string | null }): Level =>
  p.lcDifficulty === "Easy" || p.lcDifficulty === "Medium" || p.lcDifficulty === "Hard"
    ? p.lcDifficulty
    : p.difficulty === "basic" || p.difficulty === "easy"
      ? "Easy"
      : p.difficulty === "pro" || p.difficulty === "hard"
        ? "Hard"
        : "Medium";

/** Gather every learning signal from the DB and run the learning-speed model. */
export async function measureSpeed(db: PrismaClient) {
  const [progress, revisions, stepTests, oas, subs] = await Promise.all([
    db.problemProgress.findMany({
      where: { status: { not: "NOT_STARTED" } },
      include: { problem: { select: { lcDifficulty: true, difficulty: true, leetcodeSlug: true, step: { select: { title: true } } } } },
    }),
    db.revisionAttempt.findMany({ include: { problem: { select: { step: { select: { title: true } } } } } }),
    db.stepTest.findMany({ where: { finishedAt: { not: null } } }),
    db.oaSim.findMany({ where: { finishedAt: { not: null } } }),
    db.submission.findMany({ where: { platform: "LEETCODE" }, orderBy: { submittedAt: "asc" }, select: { problemSlug: true, verdict: true } }),
  ]);

  // First LeetCode verdict per problem
  const firstVerdict = new Map<string, string>();
  for (const s of subs) if (!firstVerdict.has(s.problemSlug)) firstVerdict.set(s.problemSlug, s.verdict);

  const solves: SolveEvidence[] = [];
  for (const p of progress) {
    const step = p.problem.step?.title;
    if (!step) continue;
    const fv = p.problem.leetcodeSlug ? firstVerdict.get(p.problem.leetcodeSlug) : undefined;
    solves.push({
      step,
      level: levelOf(p.problem),
      minutes: p.timeTakenMin,
      selfRating: p.selfRating,
      hintsUsed: p.hintsUsed,
      firstTryAC: fv === undefined ? null : fv === "AC",
    });
  }

  const revs: RevisionEvidence[] = revisions
    .filter((r) => r.problem.step?.title)
    .map((r) => ({ step: r.problem.step!.title, result: r.result as RevisionEvidence["result"] }));

  // Tests: step tests, mixed tests and OA simulations, per problem
  const testRows: { problemId: number; solved: boolean }[] = [];
  for (const t of stepTests) for (const r of JSON.parse(t.resultsJson ?? "[]") as { problemId: number; solved: boolean }[]) testRows.push(r);
  for (const o of oas) {
    const res = JSON.parse(o.resultsJson ?? "{}") as { problems?: { problemId: number; result: string }[] };
    for (const r of res.problems ?? []) testRows.push({ problemId: r.problemId, solved: r.result === "SOLVED" });
  }
  const testProblems = testRows.length
    ? await db.problem.findMany({ where: { id: { in: [...new Set(testRows.map((r) => r.problemId))] } }, select: { id: true, step: { select: { title: true } } } })
    : [];
  const stepOf = new Map(testProblems.map((p) => [p.id, p.step?.title]));
  const tests: TestEvidence[] = testRows.filter((r) => stepOf.get(r.problemId)).map((r) => ({ step: stepOf.get(r.problemId)!, solved: r.solved }));

  return learningSpeed(solves, revs, tests);
}
