"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { DIAGNOSTIC_PATTERNS, DIAGNOSTIC_QUIZ } from "../../../data/phase3-data";
import { buildBaseline, gradeQuiz } from "@/lib/planner/diagnostic";
import { generateRoadmap } from "@/lib/planner/service";

/** Pick one unseen A2Z problem per core pattern, LeetCode Medium preferred, from the middle of the step. */
export async function startDiagnostic() {
  const steps = await db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } });
  const picked: { problemId: number; pattern: string }[] = [];
  for (const p of DIAGNOSTIC_PATTERNS) {
    const step = steps.find((s) => p.stepMatch.test(s.title));
    if (!step) continue;
    const unseen = await db.problem.findMany({
      where: { stepId: step.id, source: "A2Z", kind: "PRACTICE", OR: [{ progress: null }, { progress: { status: "NOT_STARTED" } }] },
      orderBy: { order: "asc" },
    });
    const mediums = unseen.filter((x) => x.lcDifficulty === "Medium" && x.leetcodeUrl);
    const pool = mediums.length ? mediums : unseen;
    const choice = pool[Math.floor(pool.length / 3)];
    if (choice) picked.push({ problemId: choice.id, pattern: p.pattern });
  }
  await db.diagnostic.deleteMany({ where: { finishedAt: null } });
  await db.diagnostic.create({ data: { minutes: 120, problemsJson: JSON.stringify(picked) } });
  redirect("/diagnostic");
}

const submitSchema = z.object({
  results: z.array(z.object({ problemId: z.number().int(), pattern: z.string(), result: z.enum(["SOLVED", "PARTIAL", "NOT_SOLVED"]), minutes: z.number().int().min(0).max(600).nullable() })),
  answers: z.record(z.string(), z.number().int().min(0).max(3)),
});

export async function finishDiagnostic(id: number, input: z.input<typeof submitSchema>) {
  const v = submitSchema.parse(input);
  const d = await db.diagnostic.findUniqueOrThrow({ where: { id } });
  if (d.finishedAt) return { error: "Already submitted." };
  const quiz = gradeQuiz(DIAGNOSTIC_QUIZ, v.answers);
  const baseline = buildBaseline(v.results, quiz);
  const now = new Date();
  const hadBefore = await db.diagnostic.count({ where: { finishedAt: { not: null } } });
  await db.$transaction([
    db.diagnostic.update({
      where: { id },
      data: { resultsJson: JSON.stringify(v.results), quizJson: JSON.stringify(v.answers), quizScore: quiz.score, baselineJson: JSON.stringify(baseline), finishedAt: now },
    }),
    // Problems you solved in the diagnostic count as solved
    ...v.results
      .filter((r) => r.result === "SOLVED")
      .map((r) =>
        db.problemProgress.upsert({
          where: { problemId: r.problemId },
          create: { problemId: r.problemId, status: "SOLVED", solvedAt: now, solvedVia: "DIAGNOSTIC", timeTakenMin: r.minutes },
          update: { status: "SOLVED", solvedAt: now, solvedVia: "DIAGNOSTIC", timeTakenMin: r.minutes },
        }),
      ),
  ]);
  await generateRoadmap(db, hadBefore ? "diagnostic retaken" : "initial, from your diagnostic");
  for (const p of ["/diagnostic", "/roadmap", "/", "/dsa"]) revalidatePath(p);
  return { ok: true };
}
