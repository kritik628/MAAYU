/**
 * Spaced repetition (deterministic, no LLM).
 *
 * Stages:
 *   -1  nothing scheduled
 *    0  failed / forgot / needed help  → back in 3 days
 *    1  partial, or recalled once after failing → 7 days
 *    2  recalled again               → 21 days
 *    3  recalled at the 21-day mark  → 21 days (the spec: "recalled items come back after 21 days")
 *    4  recalled twice at 21 days    → MASTERED, light check every 45 days
 */

export type RevisionResult = "RECALLED" | "PARTIAL" | "FORGOT";

export const STAGE_DAYS = [3, 7, 21, 21, 45] as const;
export const MASTERED_STAGE = 4;

export interface SrsState {
  srStage: number; // -1 if never scheduled
}

export interface SrsNext {
  srStage: number;
  days: number;
  mastered: boolean;
}

export function nextAfterRevision(state: SrsState, result: RevisionResult): SrsNext {
  let stage: number;
  if (result === "FORGOT") stage = 0;
  else if (result === "PARTIAL") stage = 1;
  else if (state.srStage < 0) stage = 3; // first revision, recalled cleanly → 21 days
  else stage = Math.min(state.srStage + 1, MASTERED_STAGE);
  return { srStage: stage, days: STAGE_DAYS[stage], mastered: stage === MASTERED_STAGE };
}

/** When a problem was solved with a struggle or a peek at the solution: back in 3 days. */
export function scheduleAfterStruggle(): SrsNext {
  return { srStage: 0, days: STAGE_DAYS[0], mastered: false };
}

export function addDays(from: Date, days: number): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d;
}
