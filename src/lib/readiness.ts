/**
 * Readiness score per company tier — deterministic and explainable.
 * Every component is 0..1. Weights differ per tier. Anything not measured yet
 * counts as 0 and is labelled as such, so the score never flatters.
 */

export type Tier = "AMAZON" | "PRODUCT" | "FINTECH" | "STARTUP";

export interface ReadinessInput {
  a2zTotal: number;
  a2zSolved: number;
  a2zRevised: number;
  /** solved fraction per core A2Z step (0..1) */
  stepCoverage: { title: string; solved: number }[];
  contestRating: number | null; // best of LC rating (CF mapped is not comparable, so LC)
  milestonesTotal: number;
  milestonesVerified: number;
  csScore: number | null; // concept quizzes (+ diagnostic); null = not measured
  /** per-subject accuracy for the explanation, e.g. { OOPS: 0.8, DBMS: null } */
  csBySubject?: Record<string, number | null>;
  /** timed tests: mean score of recent step/mixed tests, and the latest OA simulation per kind */
  tests?: { recent: number | null; count: number; oa: { AMAZON: number | null; FINTECH: number | null } };
  /** mean overall of the last 4 scored mock interviews (0..1) */
  mocks?: { recent: number | null; count: number; humans: number };
}

export interface Component {
  key: "dsa" | "revision" | "breadth" | "contest" | "project" | "cs" | "tests" | "mocks";
  label: string;
  value: number; // 0..1
  weight: number;
  note: string;
}

export interface Readiness {
  tier: Tier;
  score: number; // 0..100
  components: Component[];
  dragging: Component[]; // biggest weighted gaps first
}

const WEIGHTS: Record<Tier, Record<Component["key"], number>> = {
  AMAZON: { dsa: 0.2, revision: 0.1, breadth: 0.15, contest: 0.1, project: 0.15, cs: 0.1, tests: 0.1, mocks: 0.1 },
  PRODUCT: { dsa: 0.2, revision: 0.1, breadth: 0.15, contest: 0.1, project: 0.15, cs: 0.1, tests: 0.1, mocks: 0.1 },
  FINTECH: { dsa: 0.15, revision: 0.1, breadth: 0.1, contest: 0.05, project: 0.1, cs: 0.25, tests: 0.15, mocks: 0.1 },
  STARTUP: { dsa: 0.15, revision: 0.05, breadth: 0.1, contest: 0.05, project: 0.35, cs: 0.1, tests: 0.1, mocks: 0.1 },
};

export const RATING_TARGET: Record<Tier, number> = { AMAZON: 1800, PRODUCT: 1750, FINTECH: 1600, STARTUP: 1500 };
const RATING_FLOOR = 1400;
const BREADTH_THRESHOLD = 0.6;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function computeReadiness(tier: Tier, i: ReadinessInput): Readiness {
  const w = WEIGHTS[tier];
  const dsa = i.a2zTotal ? i.a2zSolved / i.a2zTotal : 0;
  const revision = i.a2zTotal ? i.a2zRevised / i.a2zTotal : 0;
  const covered = i.stepCoverage.filter((s) => s.solved >= BREADTH_THRESHOLD);
  const breadth = i.stepCoverage.length ? covered.length / i.stepCoverage.length : 0;
  const weakSteps = i.stepCoverage
    .filter((s) => s.solved < BREADTH_THRESHOLD)
    .sort((a, b) => a.solved - b.solved)
    .slice(0, 3)
    .map((s) => `${s.title} ${pct(s.solved)}`);
  const target = RATING_TARGET[tier];
  const contest = i.contestRating == null ? 0 : clamp((i.contestRating - RATING_FLOOR) / (target - RATING_FLOOR));
  const project = i.milestonesTotal ? i.milestonesVerified / i.milestonesTotal : 0;
  const cs = i.csScore ?? 0;
  const oa = i.tests ? (tier === "FINTECH" ? i.tests.oa.FINTECH : tier === "STARTUP" ? null : i.tests.oa.AMAZON) : null;
  const parts = [i.tests?.recent ?? null, oa].filter((x): x is number => x != null);
  const tests = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
  const testsNote = !parts.length
    ? "no timed tests yet: take a step test or mixed test on /tests"
    : [i.tests?.recent != null ? `${pct(i.tests.recent)} on the last ${i.tests.count} timed test${i.tests.count === 1 ? "" : "s"}` : null, oa != null ? `latest ${tier === "FINTECH" ? "fintech" : "Amazon"} OA sim ${pct(oa)}` : null]
        .filter(Boolean)
        .join(" · ");
  const subj = Object.entries(i.csBySubject ?? {})
    .filter(([k]) => ["OOPS", "DBMS", "OS", "CN", "SQL"].includes(k))
    .map(([k, v]) => `${k} ${v == null ? "—" : pct(v)}`)
    .join(", ");

  const components: Component[] = [
    { key: "dsa", label: "A2Z solved", value: dsa, weight: w.dsa, note: `${i.a2zSolved}/${i.a2zTotal} problems` },
    { key: "revision", label: "Revised at least once", value: revision, weight: w.revision, note: `${i.a2zRevised}/${i.a2zTotal} problems` },
    {
      key: "breadth",
      label: "Pattern breadth",
      value: breadth,
      weight: w.breadth,
      note: `${covered.length}/${i.stepCoverage.length} steps ≥60% solved${weakSteps.length ? ` · weakest: ${weakSteps.join(", ")}` : ""}`,
    },
    {
      key: "contest",
      label: "Contest rating",
      value: contest,
      weight: w.contest,
      note: i.contestRating == null ? `no rating yet · target ${target}` : `${Math.round(i.contestRating)} vs target ${target}`,
    },
    { key: "project", label: "BarberBook claims verified", value: project, weight: w.project, note: `${i.milestonesVerified}/${i.milestonesTotal} verified` },
    { key: "cs", label: "CS fundamentals", value: cs, weight: w.cs, note: i.csScore == null ? "not measured yet: take a concept quiz on /tests" : `${pct(cs)}${subj ? ` · ${subj}` : ""}` },
    { key: "tests", label: "Timed tests", value: tests, weight: w.tests, note: testsNote },
    {
      key: "mocks",
      label: "Mock interviews",
      value: i.mocks?.recent ?? 0,
      weight: w.mocks,
      note:
        i.mocks?.recent == null
          ? "no mock interviews yet: start one on /mocks"
          : `${pct(i.mocks.recent)} average over the last ${i.mocks.count}${i.mocks.humans ? ` (${i.mocks.humans} with real people in total)` : " · none with a real person yet"}`,
    },
  ];

  let score = components.reduce((a, c) => a + c.value * c.weight, 0) * 100;
  // 100% is impossible until every A2Z problem is solved AND revised.
  if (revision < 1 || dsa < 1) score = Math.min(score, 99);
  const dragging = [...components].sort((a, b) => (1 - b.value) * b.weight - (1 - a.value) * a.weight).filter((c) => c.value < 1).slice(0, 3);
  return { tier, score: Math.round(score), components, dragging };
}
