import type { PrismaClient } from "@prisma/client";

export const QUIZ_SUBJECTS: Record<string, string> = {
  OOPS: "OOPs",
  DBMS: "DBMS",
  SQL: "SQL",
  OS: "Operating Systems",
  CN: "Computer Networks",
  LLD: "Low-level design",
  BARBERBOOK: "BarberBook internals",
};

/**
 * CS accuracy per subject (0..1): quiz history, blended with the diagnostic quiz while there are
 * fewer than 10 answers in a subject. null = never measured.
 */
export async function csScores(db: PrismaClient): Promise<Record<string, number | null>> {
  const [items, diag] = await Promise.all([
    db.quizItem.groupBy({ by: ["subject"], _sum: { timesAsked: true, timesWrong: true } }),
    db.diagnostic.findFirst({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, select: { baselineJson: true } }),
  ]);
  const base = (diag?.baselineJson ? (JSON.parse(diag.baselineJson).cs as Record<string, number>) : {}) ?? {};
  const out: Record<string, number | null> = {};
  for (const subj of Object.keys(QUIZ_SUBJECTS)) {
    const row = items.find((i) => i.subject === subj);
    const asked = row?._sum.timesAsked ?? 0;
    const wrong = row?._sum.timesWrong ?? 0;
    const quiz = asked ? 1 - wrong / asked : null;
    const d = base[subj] ?? null;
    out[subj] = quiz == null ? d : d == null || asked >= 10 ? quiz : (quiz * asked + d * (10 - asked)) / 10;
  }
  return out;
}

/** One CS number for readiness: mean over the four core subjects that were measured. */
export function csOverall(scores: Record<string, number | null>): number | null {
  const core = ["OOPS", "DBMS", "OS", "CN"].map((k) => scores[k]).filter((x): x is number => x != null);
  return core.length ? core.reduce((a, b) => a + b, 0) / core.length : null;
}
