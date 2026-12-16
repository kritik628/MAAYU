import { describe, expect, it } from "vitest";
import { buildDailyPlan, type DailyInput } from "@/lib/planner/daily";
import { buildRoadmap, diffRoadmaps, type RoadmapInput } from "@/lib/planner/roadmap";
import { buildBaseline, gradeQuiz, patternStrength } from "@/lib/planner/diagnostic";

const np = (id: number, level: "Easy" | "Medium" | "Hard" = "Medium", weak = false) => ({ problemId: id, title: `P${id}`, url: `https://leetcode.com/problems/p${id}/`, level, step: "Arrays", weak });
const base = (over: Partial<DailyInput> = {}): DailyInput => ({
  hours: 4,
  energy: "OK",
  skipContest: false,
  sprint: false,
  contests: [],
  carry: [],
  dueRevisions: [],
  sprintQueue: [],
  upsolves: [],
  newProblems: [np(1), np(2), np(3), np(4), np(5), np(6, "Hard"), np(7), np(8)],
  cs: { kind: "CS", title: "OS: scheduling", url: "https://x", minutes: 50, topic: "CS:OS:scheduling" },
  project: { kind: "PROJECT", title: "BarberBook: schema", url: "/barberbook", minutes: 90, taskId: 9 },
  ...over,
});

describe("daily planner", () => {
  it("time-boxes to the hours given, with DSA, project and CS", () => {
    const p = buildDailyPlan(base());
    expect(p.mode).toBe("NORMAL");
    expect(p.total).toBeLessThanOrEqual(p.budget + 15);
    expect(p.total).toBeGreaterThan(p.budget * 0.8);
    const kinds = p.items.map((i) => i.kind);
    expect(kinds).toContain("DSA_NEW");
    expect(kinds).toContain("PROJECT");
    expect(kinds).toContain("CS");
    expect(p.items.every((i) => i.url)).toBe(true); // every item has a link
  });

  it("no Hard problems unless energy is high", () => {
    expect(buildDailyPlan(base()).items.some((i) => i.problemId === 6)).toBe(false);
    expect(buildDailyPlan(base({ energy: "HIGH", hours: 6 })).items.some((i) => i.problemId === 6)).toBe(true);
  });

  it("bad day: < 1 h or low energy → minimum viable day (1 problem + 15 min revision)", () => {
    for (const p of [buildDailyPlan(base({ hours: 0.5 })), buildDailyPlan(base({ energy: "LOW", hours: 5 }))]) {
      expect(p.mode).toBe("BAD_DAY");
      const mvd = p.items.filter((i) => i.section === "MVD");
      expect(mvd).toHaveLength(2);
      expect(mvd[1].minutes).toBe(15);
      expect(p.total).toBeLessThanOrEqual(45);
    }
  });

  it("bad day prefers a due revision as the one problem", () => {
    const p = buildDailyPlan(base({ hours: 0.5, dueRevisions: [{ problemId: 40, title: "Two Sum", step: "Arrays" }] }));
    expect(p.items[0]).toMatchObject({ kind: "DSA_REVISION", problemId: 40 });
  });

  it("contest day: contest first, lighter rest; skipping marks it virtual", () => {
    const contests = [{ contestId: 1, name: "Weekly 533", url: "https://leetcode.com/contest/weekly-contest-533/", minutes: 90, startLabel: "starts 8:00 am" }];
    const p = buildDailyPlan(base({ contests }));
    expect(p.mode).toBe("CONTEST");
    expect(p.items[0].kind).toBe("CONTEST");
    expect(p.items.some((i) => i.kind === "PROJECT")).toBe(false);
    const skip = buildDailyPlan(base({ contests, skipContest: true }));
    expect(skip.items.some((i) => i.kind === "CONTEST")).toBe(false);
    expect(skip.notes.join(" ")).toMatch(/virtual/);
  });

  it("upsolves (max 2) and due revisions come before new problems", () => {
    const upsolves = [1, 2, 3].map((i) => ({ upsolveId: i, title: `U${i}`, url: "https://x", editorialUrl: null, topics: ["DP"] }));
    const p = buildDailyPlan(base({ upsolves, dueRevisions: [{ problemId: 50, title: "R", step: "Arrays" }] }));
    const kinds = p.items.map((i) => i.kind);
    expect(kinds.filter((k) => k === "UPSOLVE")).toHaveLength(2);
    expect(kinds.indexOf("DSA_REVISION")).toBeLessThan(kinds.indexOf("DSA_NEW"));
    expect(p.notes.join(" ")).toMatch(/1 more upsolve/);
  });

  it("carried items go first, never duplicate, and stale ones get called out", () => {
    const carry = [{ kind: "DSA_NEW" as const, title: "P3", url: "u", minutes: 30, problemId: 3, carriedFromId: 77, carryCount: 3 }];
    const p = buildDailyPlan(base({ carry }));
    expect(p.items.filter((i) => i.problemId === 3)).toHaveLength(1);
    expect(p.items.find((i) => i.problemId === 3)?.carriedFromId).toBe(77);
    expect(p.notes.join(" ")).toMatch(/carried 3 days/);
  });

  it("sprint days put revision first and fill up to ~60% of DSA time", () => {
    const sprintQueue = Array.from({ length: 10 }, (_, i) => ({ problemId: 100 + i, title: `S${i}`, step: "Recursion" }));
    const p = buildDailyPlan(base({ sprint: true, sprintQueue }));
    const rev = p.items.filter((i) => i.kind === "DSA_REVISION").reduce((a, i) => a + i.minutes, 0);
    const dsa = p.items.filter((i) => i.kind.startsWith("DSA")).reduce((a, i) => a + i.minutes, 0);
    expect(rev).toBeGreaterThan(0);
    expect(rev / dsa).toBeGreaterThan(0.4);
    expect(p.items.some((i) => i.kind === "DSA_NEW")).toBe(true);
  });

  it("a long project task is time-boxed and says it continues", () => {
    const p = buildDailyPlan(base({ hours: 3, project: { kind: "PROJECT", title: "Big task", url: "/b", minutes: 120, taskId: 1 } }));
    const proj = p.items.find((i) => i.kind === "PROJECT")!;
    expect(proj.minutes).toBeLessThan(120);
    expect(proj.detail).toMatch(/continues tomorrow/);
  });
});

const rmInput = (over: Partial<RoadmapInput> = {}): RoadmapInput => ({
  start: new Date("2026-12-14T00:00:00+05:30"),
  seasonStart: new Date("2027-04-15T00:00:00+05:30"),
  hoursPerDay: 4,
  steps: [
    { order: 1, title: "Arrays", easy: 5, medium: 20, hard: 5, strength: "STRONG" },
    { order: 2, title: "Graphs", easy: 5, medium: 30, hard: 10, strength: "WEAK" },
    { order: 3, title: "Maths", easy: 5, medium: 5, hard: 5, strength: "OK" },
  ],
  unrevised: 40,
  cs: [
    { subject: "OS", remainingMin: 300, strength: "OK" },
    { subject: "CN", remainingMin: 200, strength: "WEAK" },
  ],
  project: [{ key: "a", title: "Backend", remainingMin: 600 }],
  measuredPerWeek: 5,
  ...over,
});

describe("roadmap", () => {
  it("fits a light load, with sprint weeks, step tests and weak-area re-tests", () => {
    const { items, summary } = buildRoadmap(rmInput());
    expect(summary.weeks).toBe(17);
    expect(summary.feasible).toBe(true);
    expect(summary.sprintWeeks).toBeGreaterThanOrEqual(1);
    expect(items.some((i) => i.track === "REVISION" && i.weekIndex === 0)).toBe(true);
    expect(items.filter((i) => i.track === "TEST" && i.topic === "Graphs").length).toBe(2); // step test + re-test
    expect(items.filter((i) => i.track === "DSA").reduce((a, i) => a + (i.targetCount ?? 0), 0)).toBeGreaterThanOrEqual(80);
    expect(items.some((i) => i.track === "MOCK")).toBe(true);
  });

  it("says honestly when it doesn't fit, cuts low-priority work first, and gives the hours needed", () => {
    const heavy = rmInput({
      hoursPerDay: 1.5,
      steps: [
        { order: 1, title: "Arrays", easy: 20, medium: 60, hard: 20, strength: "OK" },
        { order: 2, title: "Dynamic Programming", easy: 5, medium: 50, hard: 20, strength: "WEAK" },
        { order: 3, title: "Maths", easy: 10, medium: 10, hard: 10, strength: "OK" },
      ],
    });
    const { summary } = buildRoadmap(heavy);
    expect(summary.feasible).toBe(false);
    expect(summary.cuts[0]).toMatch(/^Maths/);
    expect(summary.requiredHoursPerDay).toBeGreaterThan(1.5);
    expect(summary.message).toMatch(/does not fit/);
  });

  it("diff reports moved, added and removed work by calendar week", () => {
    const a = buildRoadmap(rmInput()).items;
    const b = buildRoadmap(rmInput({ hoursPerDay: 2 })).items;
    const d = diffRoadmaps(a, b);
    expect(d.moved.some((m) => m.track === "DSA" && m.to > m.from)).toBe(true);
    const c = buildRoadmap(rmInput({ steps: rmInput().steps.slice(0, 2) })).items;
    expect(diffRoadmaps(a, c).removed.some((r) => r.topic === "Maths")).toBe(true);
  });
});

describe("diagnostic", () => {
  it("pattern strength from result and time", () => {
    expect(patternStrength({ result: "SOLVED", minutes: 20 })).toBe("STRONG");
    expect(patternStrength({ result: "SOLVED", minutes: 40 })).toBe("OK");
    expect(patternStrength({ result: "PARTIAL", minutes: 50 })).toBe("OK");
    expect(patternStrength({ result: "NOT_SOLVED", minutes: null })).toBe("WEAK");
  });
  it("quiz grading per subject; unanswered counts as wrong", () => {
    const qs = [
      { id: "a", subject: "OS", answer: 1 },
      { id: "b", subject: "OS", answer: 0 },
      { id: "c", subject: "CN", answer: 2 },
    ];
    const g = gradeQuiz(qs, { a: 1, b: 3 });
    expect(g.score).toBeCloseTo(1 / 3);
    expect(g.bySubject).toEqual({ OS: 0.5, CN: 0 });
    expect(g.wrong).toEqual(["b", "c"]);
    expect(buildBaseline([{ problemId: 1, pattern: "DP", result: "NOT_SOLVED", minutes: null }], g).patterns).toEqual({ DP: "WEAK" });
  });
});

describe("roadmap honesty", () => {
  it("names steps the season cuts off instead of dropping them", () => {
    const { items, summary } = buildRoadmap(
      rmInput({
        hoursPerDay: 1,
        steps: [
          { order: 1, title: "Arrays", easy: 10, medium: 80, hard: 20, strength: "WEAK" },
          { order: 2, title: "Dynamic Programming", easy: 5, medium: 50, hard: 20, strength: "WEAK" },
        ],
      }),
    );
    expect(items.some((i) => i.track === "DSA" && i.topic === "Dynamic Programming")).toBe(false);
    expect(summary.cuts.join(" ")).toMatch(/Not reached before the season.*Dynamic Programming \(75\)/);
    expect(summary.message).toMatch(/never reach.*Dynamic Programming/);
  });
});
