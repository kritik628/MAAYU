/** Diagnostic grading — pure. */
import type { Strength } from "./roadmap";

export type ProblemResult = "SOLVED" | "PARTIAL" | "NOT_SOLVED";

export interface DiagResult {
  problemId: number;
  pattern: string;
  result: ProblemResult;
  minutes: number | null;
}

/** Solved in ≤ 25 min → strong; solved slower, or partial → ok; not solved → weak. */
export function patternStrength(r: Pick<DiagResult, "result" | "minutes">): Strength {
  if (r.result === "SOLVED") return r.minutes != null && r.minutes <= 25 ? "STRONG" : "OK";
  if (r.result === "PARTIAL") return "OK";
  return "WEAK";
}

export function gradeQuiz(
  questions: { id: string; subject: string; answer: number }[],
  answers: Record<string, number | undefined>,
): { score: number; bySubject: Record<string, number>; wrong: string[] } {
  const bySubject: Record<string, { n: number; ok: number }> = {};
  const wrong: string[] = [];
  for (const q of questions) {
    const s = (bySubject[q.subject] ??= { n: 0, ok: 0 });
    s.n++;
    if (answers[q.id] === q.answer) s.ok++;
    else wrong.push(q.id);
  }
  const total = questions.length;
  return {
    score: total ? (total - wrong.length) / total : 0,
    bySubject: Object.fromEntries(Object.entries(bySubject).map(([k, v]) => [k, v.ok / v.n])),
    wrong,
  };
}

export function buildBaseline(results: DiagResult[], quiz: ReturnType<typeof gradeQuiz>) {
  return {
    patterns: Object.fromEntries(results.map((r) => [r.pattern, patternStrength(r)])) as Record<string, Strength>,
    cs: quiz.bySubject,
  };
}
