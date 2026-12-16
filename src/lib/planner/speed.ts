/**
 * Learning-speed model, per A2Z step. Pure and deterministic.
 *
 * Signals (each optional; a step is judged only on what was measured):
 *   speed      time taken vs the expected time for that difficulty (Easy 15 / Medium 30 / Hard 45 min)
 *   firstTry   first-attempt acceptance on LeetCode
 *   help       share solved without hints / the solution ("needed solution", "struggled", hints used)
 *   retention  spaced-repetition revisits: recalled = 1, partial = 0.5, forgot = 0
 *   tests      step tests, mixed tests and OA simulations: share of problems solved
 *
 * Output feeds the roadmap: strength (WEAK/OK/STRONG) and a time factor that scales how long
 * new problems in that step are planned to take.
 */
import { NEW_MIN, type Level, type Strength } from "./roadmap";

export interface SolveEvidence {
  step: string;
  level: Level;
  minutes: number | null;
  selfRating: string | null; // EASY | STRUGGLED | NEEDED_SOLUTION
  hintsUsed: number;
  firstTryAC: boolean | null;
}
export interface RevisionEvidence {
  step: string;
  result: "RECALLED" | "PARTIAL" | "FORGOT";
}
export interface TestEvidence {
  step: string;
  solved: boolean;
}

export interface TopicSpeed {
  step: string;
  solves: number;
  timed: number;
  /** actual / expected time (1 = on pace, 2 = twice as slow) */
  timeRatio: number | null;
  perHour: number | null;
  firstTryRate: number | null;
  helpRate: number | null;
  retention: number | null;
  testScore: number | null;
  /** 0..1 composite over the measured signals */
  score: number | null;
  /** number of data points behind the verdict */
  evidence: number;
  strength: Strength | null; // null = not enough evidence to judge
  /** planning multiplier for new problems in this step (null = not measured, use the strength default) */
  timeFactor: number | null;
  notes: string[];
}

export const MIN_EVIDENCE = 5;
const WEIGHTS = { speed: 0.25, firstTry: 0.15, help: 0.2, retention: 0.2, tests: 0.2 };
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function learningSpeed(solves: SolveEvidence[], revisions: RevisionEvidence[], tests: TestEvidence[]): TopicSpeed[] {
  const steps = new Set([...solves.map((s) => s.step), ...revisions.map((r) => r.step), ...tests.map((t) => t.step)]);
  const out: TopicSpeed[] = [];
  for (const step of steps) {
    const sv = solves.filter((s) => s.step === step);
    // Ignore absurd timings (left the timer running, typo'd 600 min): over 4× expected or under 2 min.
    const timedRows = sv.filter((s) => s.minutes != null && s.minutes >= 2 && s.minutes <= NEW_MIN[s.level] * 4);
    const timeRatio = avg(timedRows.map((s) => s.minutes! / NEW_MIN[s.level]));
    const totalMin = timedRows.reduce((a, s) => a + s.minutes!, 0);
    const perHour = timedRows.length ? (timedRows.length / totalMin) * 60 : null;

    const tried = sv.filter((s) => s.firstTryAC != null);
    const firstTryRate = tried.length ? tried.filter((s) => s.firstTryAC).length / tried.length : null;

    const rated = sv.filter((s) => s.selfRating != null || s.hintsUsed > 0);
    const helped = rated.filter((s) => s.selfRating === "NEEDED_SOLUTION" || s.selfRating === "STRUGGLED" || s.hintsUsed > 0);
    const helpRate = rated.length ? helped.length / rated.length : null;

    const rv = revisions.filter((r) => r.step === step);
    const retention = avg(rv.map((r) => (r.result === "RECALLED" ? 1 : r.result === "PARTIAL" ? 0.5 : 0)));

    const tv = tests.filter((t) => t.step === step);
    const testScore = tv.length ? tv.filter((t) => t.solved).length / tv.length : null;

    const parts: { w: number; v: number }[] = [];
    if (timeRatio != null) parts.push({ w: WEIGHTS.speed, v: clamp((2 - timeRatio) / 1.5) }); // 0.5× → 1, 1× → 0.67, 2× → 0
    if (firstTryRate != null) parts.push({ w: WEIGHTS.firstTry, v: firstTryRate });
    if (helpRate != null) parts.push({ w: WEIGHTS.help, v: 1 - helpRate });
    if (retention != null) parts.push({ w: WEIGHTS.retention, v: retention });
    if (testScore != null) parts.push({ w: WEIGHTS.tests, v: testScore });
    const wsum = parts.reduce((a, p) => a + p.w, 0);
    const score = wsum ? parts.reduce((a, p) => a + p.w * p.v, 0) / wsum : null;

    const evidence = timedRows.length + tried.length + rated.length + rv.length + tv.length * 2; // a timed test counts double
    const strength: Strength | null = score == null || evidence < MIN_EVIDENCE ? null : score >= 0.72 ? "STRONG" : score <= 0.45 ? "WEAK" : "OK";

    // Planning factor: measured time ratio, shrunk towards 1 when there are few timed solves.
    const k = 3;
    const timeFactor = timeRatio != null && timedRows.length >= 3 ? Math.round(clamp((timedRows.length * timeRatio + k) / (timedRows.length + k), 0.6, 1.8) * 100) / 100 : null;

    const notes: string[] = [];
    if (timeRatio != null && timedRows.length >= 3) notes.push(timeRatio > 1.3 ? `${timeRatio.toFixed(1)}× slower than expected` : timeRatio < 0.8 ? `faster than expected (${timeRatio.toFixed(1)}×)` : "on pace");
    if (helpRate != null && rated.length >= 3 && helpRate >= 0.4) notes.push(`needed help on ${pct(helpRate)}`);
    if (retention != null && rv.length >= 3 && retention < 0.6) notes.push(`retains ${pct(retention)} on revisits`);
    if (testScore != null && testScore < 0.5) notes.push(`tests: ${pct(testScore)} solved`);
    if (firstTryRate != null && tried.length >= 3 && firstTryRate < 0.4) notes.push(`first-try AC ${pct(firstTryRate)}`);

    out.push({ step, solves: sv.length, timed: timedRows.length, timeRatio, perHour, firstTryRate, helpRate, retention, testScore, score, evidence, strength, timeFactor, notes });
  }
  return out.sort((a, b) => (a.score ?? 2) - (b.score ?? 2));
}
