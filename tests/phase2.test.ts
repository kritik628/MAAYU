import { describe, expect, it } from "vitest";
import { nextAfterRevision, scheduleAfterStruggle } from "@/lib/srs";
import { computeReadiness } from "@/lib/readiness";
import { buildIcs } from "@/lib/ics";
import { calendarToDays, currentStreak, lcScheduleFallback, lcVerdict, matchSolved } from "@/lib/sync/match";
import { analyzeCodeforces, analyzeLeetCode, upsolveDate } from "@/lib/contest/analyze";
import { weekStart } from "@/lib/progress/queries";

describe("spaced repetition (3 → 7 → 21)", () => {
  it("forgot → 3 days, partial → 7 days", () => {
    expect(nextAfterRevision({ srStage: 3 }, "FORGOT")).toMatchObject({ srStage: 0, days: 3 });
    expect(nextAfterRevision({ srStage: -1 }, "PARTIAL")).toMatchObject({ srStage: 1, days: 7 });
  });
  it("first clean recall → 21 days; forgot path climbs 3 → 7 → 21", () => {
    expect(nextAfterRevision({ srStage: -1 }, "RECALLED")).toMatchObject({ days: 21, mastered: false });
    const a = nextAfterRevision({ srStage: -1 }, "FORGOT");
    const b = nextAfterRevision(a, "RECALLED");
    const c = nextAfterRevision(b, "RECALLED");
    expect([a.days, b.days, c.days]).toEqual([3, 7, 21]);
  });
  it("two recalls at 21 days → mastered", () => {
    const r = nextAfterRevision(nextAfterRevision({ srStage: -1 }, "RECALLED"), "RECALLED");
    expect(r.mastered).toBe(true);
  });
  it("struggled on first solve → back in 3 days", () => {
    expect(scheduleAfterStruggle().days).toBe(3);
  });
});

describe("readiness", () => {
  const base = {
    a2zTotal: 100,
    a2zSolved: 100,
    a2zRevised: 100,
    stepCoverage: [{ title: "Arrays", solved: 1 }],
    contestRating: 2000,
    milestonesTotal: 4,
    milestonesVerified: 4,
    csScore: 1,
    tests: { recent: 1, count: 3, oa: { AMAZON: 1, FINTECH: 1 } },
    mocks: { recent: 1, count: 4, humans: 1 },
  };
  it("100 only when everything is solved and revised", () => {
    expect(computeReadiness("AMAZON", base).score).toBe(100);
    expect(computeReadiness("AMAZON", { ...base, a2zRevised: 99 }).score).toBeLessThanOrEqual(99);
  });
  it("unmeasured things count as zero and show up in 'dragging'", () => {
    const r = computeReadiness("FINTECH", { ...base, csScore: null });
    expect(r.score).toBe(75); // FINTECH weighs CS at 25%
    expect(r.dragging[0].key).toBe("cs");
  });
  it("contest rating maps 1400 → 0 and the tier target → 1", () => {
    const at = (rating: number) => computeReadiness("AMAZON", { ...base, contestRating: rating }).components.find((c) => c.key === "contest")!.value;
    expect(at(1400)).toBe(0);
    expect(at(1600)).toBeCloseTo(0.5);
    expect(at(1800)).toBe(1);
  });
});

describe("ics", () => {
  it("has 24h and 1h alarms and escapes text", () => {
    const s = buildIcs([{ uid: "x", title: "Weekly, 533", start: new Date("2026-12-20T02:30:00Z"), durationSec: 5400, url: "https://leetcode.com/contest/weekly-contest-533/" }]);
    expect(s).toContain("DTSTART:20261220T023000Z");
    expect(s).toContain("DTEND:20261220T040000Z");
    expect(s).toContain("TRIGGER:-PT24H");
    expect(s).toContain("TRIGGER:-PT1H");
    expect(s).toContain("SUMMARY:Weekly\\, 533");
    expect(s.split("\r\n").length).toBeGreaterThan(10);
  });
});

describe("sync matching", () => {
  const p = (id: number, slug: string | null, status = "NOT_STARTED") => ({ id, leetcodeSlug: slug, status, solvedAt: null });
  it("marks only untouched A2Z problems, via canonical slugs", () => {
    const at = new Date("2026-12-01T10:00:00Z");
    const marks = matchSolved(
      [p(1, "two-sum"), p(2, "implement-strstr"), p(3, "valid-anagram", "REVISED"), p(4, null), p(5, "jump-game")],
      new Map([
        ["two-sum", at],
        ["find-the-index-of-the-first-occurrence-in-a-string", null],
        ["valid-anagram", at],
      ]),
      new Date("2026-12-16T00:00:00Z"),
    );
    expect(marks.map((m) => m.problemId)).toEqual([1, 2]);
    expect(marks[0].solvedAt).toEqual(at);
    expect(marks[1].solvedAt.toISOString()).toBe("2026-12-16T00:00:00.000Z");
  });
  it("verdicts, calendar and streak", () => {
    expect(lcVerdict("Wrong Answer")).toBe("WA");
    expect(lcVerdict("Time Limit Exceeded")).toBe("TLE");
    expect(calendarToDays({ "1765843200": 4 })).toEqual([{ date: "2025-12-16", submissions: 4 }]);
    const active = new Set(["2026-12-13", "2026-12-14", "2026-12-15"]);
    expect(currentStreak(active, "2026-12-16")).toBe(3); // today not done yet: streak still alive
    expect(currentStreak(new Set([...active, "2026-12-16"]), "2026-12-16")).toBe(4);
    expect(currentStreak(new Set(["2026-12-10"]), "2026-12-16")).toBe(0);
  });
  it("LeetCode schedule fallback: Sunday 8 AM IST weekly, alternate Saturday 8 PM IST biweekly", () => {
    const list = lcScheduleFallback(new Date("2026-12-16T00:00:00Z"), 21, 1797690600);
    const weekly = list.filter((c) => c.kind === "WEEKLY").map((c) => c.start.toISOString());
    const bi = list.filter((c) => c.kind === "BIWEEKLY").map((c) => c.start.toISOString());
    expect(weekly[0]).toBe("2026-12-20T02:30:00.000Z");
    expect(weekly).toHaveLength(3);
    expect(bi).toEqual(["2026-12-19T14:30:00.000Z", "2027-01-02T14:30:00.000Z"]);
  });
});

describe("contest analysis", () => {
  const start = new Date("2026-11-14T14:30:00Z");
  const min = (m: number) => new Date(start.getTime() + m * 60000);
  it("LeetCode: times, wrong attempts, topics, signals", () => {
    const a = analyzeLeetCode({
      name: "Biweekly 195",
      start,
      durationSec: 5400,
      questions: [
        { slug: "a", title: "A", credit: 3 },
        { slug: "b", title: "B", credit: 4 },
        { slug: "c", title: "C", credit: 5 },
      ],
      meta: new Map([["c", { difficulty: "Hard", tags: ["Dynamic Programming"] }]]),
      submissions: [
        { key: "a", at: min(25), verdict: "AC" },
        { key: "b", at: min(40), verdict: "WA" },
        { key: "b", at: min(45), verdict: "WA" },
        { key: "b", at: min(50), verdict: "AC" },
        { key: "c", at: min(80), verdict: "TLE" },
      ],
      rank: 9000,
      ratingBefore: 1500,
      ratingAfter: 1480,
      solvedReported: 2,
      history: [{ solved: 1, ratingAfter: 1500 }],
    });
    expect(a.problems.map((p) => [p.solved, p.minutesToSolve, p.wrongAttempts])).toEqual([
      [true, 25, 0],
      [true, 50, 2],
      [false, null, 1],
    ]);
    expect(a.signals.join(" ")).toMatch(/Slow start/);
    expect(a.signals.join(" ")).toMatch(/TLE/);
    expect(a.signals.join(" ")).toMatch(/Dynamic Programming/);
    expect(a.comparison.avgSolvedBefore).toBe(1);
    expect(a.dataGaps).toEqual([]);
  });
  it("LeetCode: says so when official result and seen submissions disagree", () => {
    const a = analyzeLeetCode({
      name: "x",
      start,
      durationSec: 5400,
      questions: [{ slug: "a", title: "A", credit: 3 }],
      meta: new Map(),
      submissions: [{ key: "a", at: min(10), verdict: "AC" }],
      rank: 0,
      ratingBefore: null,
      ratingAfter: 1500,
      solvedReported: 0,
      history: [],
    });
    expect(a.dataGaps[0]).toMatch(/didn't count officially/);
  });
  it("Codeforces: per-problem outcome", () => {
    const a = analyzeCodeforces({
      contestId: 2300,
      name: "Div 2",
      start,
      durationSec: 7200,
      problems: [
        { index: "A", name: "A", rating: 800, tags: ["math"] },
        { index: "B", name: "B", rating: 1200, tags: ["greedy"] },
      ],
      submissions: [{ key: "2300A", at: min(9), verdict: "AC" }],
      rank: 12000,
      ratingBefore: null,
      ratingAfter: null,
      history: [],
    });
    expect(a.solved).toBe(1);
    expect(a.problems[1]).toMatchObject({ solved: false, difficulty: "1200", url: "https://codeforces.com/contest/2300/problem/B" });
  });
  it("upsolves land on the next IST day", () => {
    // Biweekly ends 22:00 IST Saturday → upsolve Sunday 00:00 IST
    expect(upsolveDate(new Date("2026-12-19T16:00:00Z")).toISOString()).toBe("2026-12-19T18:30:00.000Z");
  });
  it("weekStart is Monday", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });
});
