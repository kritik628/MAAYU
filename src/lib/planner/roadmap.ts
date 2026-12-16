/**
 * Adaptive roadmap — deterministic. Splits the weeks left until placement season
 * across DSA (A2Z), CS fundamentals, BarberBook, Amazon prep and contests, using
 * your real hours, what's left, and how fast you've actually been going.
 * Pure: no DB, no clock, no LLM.
 */

export type Level = "Easy" | "Medium" | "Hard";
export type Strength = "STRONG" | "OK" | "WEAK";

export const NEW_MIN: Record<Level, number> = {
  Easy: 15,
  Medium: 30,
  Hard: 45,
};
export const REVISION_MIN = 20;
export const WEAK_FACTOR = 1.3;
export const STRONG_FACTOR = 0.8;
export const STUDY_DAYS_PER_WEEK = 6; // one buffer day per week

export interface StepLeft {
  order: number;
  title: string;
  easy: number;
  medium: number;
  hard: number;
  strength: Strength;
  /** Measured by the learning-speed model; overrides the strength default when set. */
  timeFactor?: number | null;
}

export interface RoadmapInput {
  start: Date; // Monday 00:00 IST of the current week
  seasonStart: Date;
  hoursPerDay: number;
  steps: StepLeft[]; // A2Z, sheet order, remaining (unsolved) counts
  unrevised: number; // solved but never revised
  cs: { subject: string; remainingMin: number; strength: Strength }[]; // syllabus order
  project: { key: string; title: string; remainingMin: number }[]; // unfinished milestones, in order
  /** Measured A2Z problems per week over the last 4 weeks (null = not enough data). */
  measuredPerWeek: number | null;
}

export interface PlannedItem {
  weekIndex: number;
  weekStart: Date;
  track:
    | "DSA"
    | "REVISION"
    | "CS"
    | "PROJECT"
    | "AMAZON"
    | "CONTEST"
    | "TEST"
    | "MOCK";
  topic: string;
  target: string;
  targetCount: number | null;
  notes?: string;
}

export interface RoadmapSummary {
  weeks: number;
  hoursPerDay: number;
  weeklyHours: number;
  sprintWeeks: number;
  dsa: { neededHours: number; availableHours: number };
  project: {
    neededHours: number;
    availableHours: number;
    finishWeek: number | null;
    mustFinishBy: number;
  };
  cs: { neededHours: number; availableHours: number };
  feasible: boolean;
  requiredHoursPerDay: number;
  cuts: string[];
  paceNote: string | null;
  message: string;
}

const levelCost = (s: StepLeft, l: Level) =>
  NEW_MIN[l] *
  (s.timeFactor ??
  (s.strength === "WEAK"
    ? WEAK_FACTOR
    : s.strength === "STRONG"
      ? STRONG_FACTOR
      : 1));
const stepCost = (s: StepLeft) =>
  s.easy * levelCost(s, "Easy") +
  s.medium * levelCost(s, "Medium") +
  s.hard * levelCost(s, "Hard");
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const hrs = (min: number) => Math.round(min / 6) / 10;

/** Steps that are cut first when time runs short (least asked in Amazon/product interviews). */
const LOW_PRIORITY = [/maths/i, /strings \(advanced/i, /bit manipulation/i];

export function buildRoadmap(input: RoadmapInput): {
  items: PlannedItem[];
  summary: RoadmapSummary;
} {
  const weeks = Math.max(
    1,
    Math.floor(
      (input.seasonStart.getTime() - input.start.getTime()) / (7 * 86400000),
    ),
  );
  const weeklyMin = input.hoursPerDay * 60 * STUDY_DAYS_PER_WEEK;
  const finalPhase = Math.min(6, Math.max(0, weeks - 2)); // last ~6 weeks: OA sims, mocks, LP stories
  const mustFinishProjectBy = Math.max(0, weeks - 5); // BarberBook verified ≥4 weeks before season

  // Shares of the week per track (final phase shifts time to Amazon prep).
  const share = (w: number) =>
    w >= weeks - finalPhase
      ? { dsa: 0.45, project: 0.1, cs: 0.25, amazon: 0.2 }
      : { dsa: 0.55, project: 0.25, cs: 0.2, amazon: 0 };

  // Revision sprint: revise everything already solved, 60% of DSA time, at most 3 weeks.
  const dsaWeek0 = weeklyMin * share(0).dsa;
  const sprintWeeks =
    input.unrevised > 0
      ? Math.min(
          3,
          Math.max(
            1,
            Math.ceil((input.unrevised * REVISION_MIN) / (dsaWeek0 * 0.6)),
          ),
        )
      : 0;

  // ── Feasibility + cuts ──
  let dsaAvailable = 0;
  let projAvailable = 0;
  let csAvailable = 0;
  for (let w = 0; w < weeks; w++) {
    const s = share(w);
    const dsa = weeklyMin * s.dsa;
    // New-problem capacity: sprint weeks 40%, later 80% (20% stays for spaced-repetition revisits).
    dsaAvailable += dsa * (w < sprintWeeks ? 0.4 : 0.8);
    if (w < mustFinishProjectBy || s.project > 0)
      projAvailable +=
        weeklyMin * s.project * (w < mustFinishProjectBy ? 1 : 0);
    csAvailable += weeklyMin * s.cs;
  }

  const steps = input.steps.map((s) => ({ ...s }));
  const cuts: string[] = [];
  const need = () => steps.reduce((a, s) => a + stepCost(s), 0);
  if (need() > dsaAvailable) {
    // 1) Low-priority steps: keep Medium only.
    for (const re of LOW_PRIORITY) {
      if (need() <= dsaAvailable) break;
      for (const s of steps.filter((x) => re.test(x.title))) {
        if (s.easy + s.hard > 0)
          cuts.push(
            `${s.title}: dropped ${s.easy} Easy + ${s.hard} Hard, kept ${s.medium} Medium`,
          );
        s.easy = 0;
        s.hard = 0;
      }
    }
    // 2) Easy problems in steps you're not weak at: skim instead (half the cost is gone).
    if (need() > dsaAvailable) {
      for (const s of steps.filter(
        (x) => x.strength !== "WEAK" && x.easy > 3,
      )) {
        if (need() <= dsaAvailable) break;
        const keep = Math.ceil(s.easy / 3);
        cuts.push(
          `${s.title}: ${s.easy - keep} of ${s.easy} Easy problems become optional`,
        );
        s.easy = keep;
      }
    }
    // 3) Hard problems in steps you're not weak at: keep a third.
    if (need() > dsaAvailable) {
      for (const s of steps.filter(
        (x) => x.strength !== "WEAK" && x.hard > 2,
      )) {
        if (need() <= dsaAvailable) break;
        const keep = Math.ceil(s.hard / 3);
        cuts.push(
          `${s.title}: ${s.hard - keep} of ${s.hard} Hard problems moved to "after placements"`,
        );
        s.hard = keep;
      }
    }
  }
  const dsaNeeded = need();
  const projNeeded = input.project.reduce((a, p) => a + p.remainingMin, 0);
  const csNeeded = input.cs.reduce(
    (a, c) =>
      a +
      c.remainingMin *
        (c.strength === "STRONG" ? 0.7 : c.strength === "WEAK" ? 1.2 : 1),
    0,
  );

  // ── Week-by-week allocation ──
  const items: PlannedItem[] = [];
  const weekStart = (w: number) => addDays(input.start, w * 7);
  let stepIdx = 0;
  let stepLeftMin = steps.length ? stepCost(steps[0]) : 0;
  let stepDoneCount = 0;
  let csIdx = 0;
  let csLeftMin = input.cs.length ? input.cs[0].remainingMin : 0;
  let projIdx = 0;
  let projLeftMin = input.project.length ? input.project[0].remainingMin : 0;
  let projectFinishWeek: number | null = input.project.length ? null : -1;
  const weakRetests: { week: number; title: string }[] = [];

  for (let w = 0; w < weeks; w++) {
    const s = share(w);
    const ws = weekStart(w);
    const push = (
      track: PlannedItem["track"],
      topic: string,
      target: string,
      targetCount: number | null = null,
      notes?: string,
    ) =>
      items.push({
        weekIndex: w,
        weekStart: ws,
        track,
        topic,
        target,
        targetCount,
        notes,
      });

    // Revision sprint / spaced repetition
    if (w < sprintWeeks) {
      const n = Math.ceil(input.unrevised / sprintWeeks);
      push(
        "REVISION",
        "Revision sprint",
        `revise ${n} solved problems (approach from memory, then code)`,
        n,
      );
    }

    // New A2Z problems, in sheet order
    let budget = weeklyMin * s.dsa * (w < sprintWeeks ? 0.4 : 0.8);
    while (budget > 1 && stepIdx < steps.length) {
      const step = steps[stepIdx];
      const total = step.easy + step.medium + step.hard;
      if (total === 0 || stepLeftMin <= 0) {
        stepIdx++;
        stepLeftMin = stepIdx < steps.length ? stepCost(steps[stepIdx]) : 0;
        stepDoneCount = 0;
        continue;
      }
      const use = Math.min(budget, stepLeftMin);
      const avg = stepCost(step) / total;
      const count = Math.max(1, Math.round(use / avg));
      const n = Math.min(count, total - stepDoneCount);
      stepDoneCount += n;
      stepLeftMin -= use;
      budget -= use;
      const finishing = stepLeftMin <= 1;
      // Rounding can leave a sliver of time with every problem already allocated: no empty "0 new problems" row
      if (n > 0)
        push(
          "DSA",
          step.title,
          `${n} new problem${n === 1 ? "" : "s"}${finishing ? " (finish the step)" : ""}`,
          n,
          step.strength === "WEAK"
            ? "weak area: extra time per problem"
            : step.strength === "STRONG"
              ? "strong area: compressed"
              : undefined,
        );
      if (finishing) {
        push("TEST", step.title, "step test: 2–3 unseen problems, timed", 3);
        if (step.strength === "WEAK")
          weakRetests.push({ week: w + 2, title: step.title });
      }
    }
    for (const r of weakRetests.filter((x) => x.week === w))
      push("TEST", r.title, "re-test (weak area): 2 unseen problems, timed", 2);
    if (w >= sprintWeeks && w > 0)
      push(
        "REVISION",
        "Spaced repetition",
        "all reviews due this week (3 → 7 → 21 days)",
        null,
      );
    if (w > 0 && w % 2 === 0)
      push(
        "TEST",
        "Mixed revision test",
        "mixed test across every topic done so far, weighted to weak areas",
        null,
      );

    // CS fundamentals, in syllabus order
    let csBudget = weeklyMin * s.cs;
    while (csBudget > 1 && csIdx < input.cs.length) {
      const c = input.cs[csIdx];
      const factor =
        c.strength === "STRONG" ? 0.7 : c.strength === "WEAK" ? 1.2 : 1;
      if (csLeftMin <= 0) {
        csIdx++;
        csLeftMin = csIdx < input.cs.length ? input.cs[csIdx].remainingMin : 0;
        continue;
      }
      const useReal = Math.min(csBudget, csLeftMin * factor);
      csLeftMin -= useReal / factor;
      csBudget -= useReal;
      push(
        "CS",
        c.subject,
        `${hrs(useReal)} h${csLeftMin <= 1 ? " (finish)" : ""}`,
        null,
      );
    }

    // BarberBook milestones, in order
    let pBudget =
      w < mustFinishProjectBy || w < weeks - finalPhase
        ? weeklyMin * s.project
        : 0;
    if (w >= mustFinishProjectBy && projIdx < input.project.length)
      pBudget = Math.max(pBudget, weeklyMin * 0.25); // late: keep going, but flagged
    while (pBudget > 1 && projIdx < input.project.length) {
      if (projLeftMin <= 0) {
        projIdx++;
        projLeftMin =
          projIdx < input.project.length
            ? input.project[projIdx].remainingMin
            : 0;
        continue;
      }
      const p = input.project[projIdx];
      const use = Math.min(pBudget, projLeftMin);
      projLeftMin -= use;
      pBudget -= use;
      push(
        "PROJECT",
        p.title,
        `${hrs(use)} h${projLeftMin <= 1 ? " (finish + collect evidence)" : ""}`,
        null,
      );
      if (projLeftMin <= 1 && projIdx === input.project.length - 1)
        projectFinishWeek = w;
    }

    // Contests every week; Amazon prep and mocks in the final phase
    push(
      "CONTEST",
      "LeetCode",
      w % 2 === 0
        ? "Weekly + Biweekly (Sat 8 PM, Sun 8 AM)"
        : "Weekly (Sun 8 AM)",
      null,
    );
    if (w >= weeks - finalPhase) {
      const k = w - (weeks - finalPhase);
      if (k < 3)
        push(
          "AMAZON",
          "Leadership Principles",
          "write 2 STAR stories from BarberBook / college work",
          2,
        );
      push(
        "AMAZON",
        "OA simulation",
        k % 2 === 0
          ? "Amazon-style OA: 2 DSA in 90 min + work-style"
          : "fintech-style OA: DSA + CS MCQs + aptitude",
        1,
      );
      const mocks = weeks - w <= 4 ? 3 : 1;
      push(
        "MOCK",
        "Mock interviews",
        `${mocks} mock${mocks > 1 ? "s" : ""}${weeks - w <= 4 ? " (at least one with a real person)" : ""}`,
        mocks,
      );
    }
  }
  if (projectFinishWeek === null && input.project.length)
    projectFinishWeek = weeks; // never finishes in time

  // Steps the season cuts off: name them, never drop them silently.
  const unreached: string[] = [];
  for (let i = stepIdx; i < steps.length; i++) {
    const st = steps[i];
    const total = st.easy + st.medium + st.hard;
    if (total === 0) continue;
    if (i === stepIdx && stepLeftMin > 1 && stepDoneCount > 0)
      unreached.push(`${st.title} (${total - stepDoneCount} of ${total} left)`);
    else if (i > stepIdx || stepDoneCount === 0)
      unreached.push(`${st.title} (${total})`);
  }
  if (unreached.length)
    cuts.push(
      `Not reached before the season at this pace: ${unreached.join(", ")}`,
    );

  const feasible =
    dsaNeeded <= dsaAvailable * 1.05 &&
    (projectFinishWeek ?? 0) <= mustFinishProjectBy;
  // Capacity scales linearly with hours/day, so the shortfall ratio gives the hours needed.
  const ratio = Math.max(
    dsaNeeded / Math.max(1, dsaAvailable),
    projNeeded / Math.max(1, projAvailable),
    0,
  );
  const requiredHoursPerDay = Math.ceil(input.hoursPerDay * ratio * 2) / 2;

  let paceNote: string | null = null;
  const totalNew = steps.reduce((a, s) => a + s.easy + s.medium + s.hard, 0);
  const plannedPerWeek = totalNew / Math.max(1, weeks - sprintWeeks * 0.6);
  if (input.measuredPerWeek != null) {
    paceNote =
      input.measuredPerWeek >= plannedPerWeek
        ? `Your last 4 weeks: ${input.measuredPerWeek.toFixed(1)} A2Z problems/week. The plan needs ${plannedPerWeek.toFixed(1)}. Keep it up.`
        : `Your last 4 weeks: ${input.measuredPerWeek.toFixed(1)} A2Z problems/week. The plan needs ${plannedPerWeek.toFixed(1)}/week, ${(plannedPerWeek / Math.max(0.1, input.measuredPerWeek)).toFixed(1)}× your current pace.`;
  }

  const message = feasible
    ? `${weeks} weeks at ${input.hoursPerDay} h/day is enough for what's left${cuts.length ? ", with the cuts below" : ""}. The risk is consistency, not the plan.`
    : `At ${input.hoursPerDay} h/day this does not fit in ${weeks} weeks. You need about ${requiredHoursPerDay} h/day${
        (projectFinishWeek ?? 0) > mustFinishProjectBy
          ? ", and BarberBook won't be verified 4 weeks before the season"
          : ""
      }${unreached.length ? `. As it stands you never reach ${unreached.map((u) => u.replace(/ \(.*$/, "")).join(", ")}` : ""}. Either raise the hours or accept that Amazon is a stretch and aim for the product/fintech tier with the full sheet done.`;

  return {
    items,
    summary: {
      weeks,
      hoursPerDay: input.hoursPerDay,
      weeklyHours: hrs(weeklyMin),
      sprintWeeks,
      dsa: { neededHours: hrs(dsaNeeded), availableHours: hrs(dsaAvailable) },
      project: {
        neededHours: hrs(projNeeded),
        availableHours: hrs(projAvailable),
        finishWeek: projectFinishWeek,
        mustFinishBy: mustFinishProjectBy,
      },
      cs: { neededHours: hrs(csNeeded), availableHours: hrs(csAvailable) },
      feasible,
      requiredHoursPerDay,
      cuts,
      paceNote,
      message,
    },
  };
}

/** Weeks are identified by their Monday (YYYY-MM-DD, IST). */
export interface RoadmapDiff {
  moved: { topic: string; track: string; from: string; to: string }[];
  added: { topic: string; track: string; week: string }[];
  removed: { topic: string; track: string; week: string }[];
  cutsAdded: string[];
  cutsRestored: string[];
}

/** What changed between two roadmaps: by (track, topic), the week it finishes. */
export function diffRoadmaps(
  prev: { track: string; topic: string; weekIndex: number; weekStart: Date }[],
  next: { track: string; topic: string; weekIndex: number; weekStart: Date }[],
  prevCuts: string[] = [],
  nextCuts: string[] = [],
): RoadmapDiff {
  const tracked = new Set(["DSA", "CS", "PROJECT"]);
  // Compare by calendar week so a re-plan in a later week doesn't look like everything moved.
  const lastWeek = (xs: typeof prev) => {
    const m = new Map<string, { track: string; topic: string; week: string }>();
    for (const x of xs) {
      if (!tracked.has(x.track)) continue;
      const key = `${x.track}|${x.topic}`;
      const wk = new Date(x.weekStart.getTime() + 5.5 * 3600000)
        .toISOString()
        .slice(0, 10);
      if (!m.has(key) || m.get(key)!.week < wk)
        m.set(key, { track: x.track, topic: x.topic, week: wk });
    }
    return m;
  };
  const a = lastWeek(prev);
  const b = lastWeek(next);
  const moved: RoadmapDiff["moved"] = [];
  const added: RoadmapDiff["added"] = [];
  const removed: RoadmapDiff["removed"] = [];
  for (const [k, v] of b) {
    const old = a.get(k);
    if (!old) added.push({ topic: v.topic, track: v.track, week: v.week });
    else if (old.week !== v.week)
      moved.push({
        topic: v.topic,
        track: v.track,
        from: old.week,
        to: v.week,
      });
  }
  for (const [k, v] of a)
    if (!b.has(k))
      removed.push({ topic: v.topic, track: v.track, week: v.week });
  return {
    moved,
    added,
    removed,
    cutsAdded: nextCuts.filter((c) => !prevCuts.includes(c)),
    cutsRestored: prevCuts.filter((c) => !nextCuts.includes(c)),
  };
}
