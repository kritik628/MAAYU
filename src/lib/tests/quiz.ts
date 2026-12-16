/** Concept quiz core: deterministic grading and spaced repetition for wrong answers. Pure. */
import { STAGE_DAYS, MASTERED_STAGE } from "@/lib/srs";

export type QuizResult = "RIGHT" | "PARTIAL" | "WRONG";

export interface QuizSrs {
  srStage: number;
  nextReviewAt: Date | null;
}

/**
 * Wrong → back in 3 days; partial → 7 days. Right on a question that's in the review queue moves it
 * up a stage (3 → 7 → 21 → 21 → 45) and graduates it after the last stage. Right on a fresh question:
 * nothing to review.
 */
export function quizNext(state: QuizSrs, result: QuizResult, now: Date): QuizSrs {
  const day = 86400e3;
  if (result === "WRONG") return { srStage: 0, nextReviewAt: new Date(now.getTime() + STAGE_DAYS[0] * day) };
  if (result === "PARTIAL") return { srStage: 1, nextReviewAt: new Date(now.getTime() + STAGE_DAYS[1] * day) };
  if (!state.nextReviewAt) return { srStage: state.srStage, nextReviewAt: null };
  const stage = state.srStage + 1;
  if (stage > MASTERED_STAGE) return { srStage: MASTERED_STAGE, nextReviewAt: null };
  return { srStage: stage, nextReviewAt: new Date(now.getTime() + STAGE_DAYS[stage] * day) };
}

export function gradeMcq(correctIndex: string, given: string | undefined): QuizResult {
  return given != null && given !== "" && Number(given) === Number(correctIndex) ? "RIGHT" : "WRONG";
}

/** Score 0..1: right = 1, partial = 0.5. */
export function quizScore(results: QuizResult[]): number {
  return results.length ? results.reduce((a, r) => a + (r === "RIGHT" ? 1 : r === "PARTIAL" ? 0.5 : 0), 0) / results.length : 0;
}

/** Normalise question text for duplicate checks. */
export const qKey = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
