import { describe, expect, it } from "vitest";
import { learningSpeed, MIN_EVIDENCE, type SolveEvidence } from "@/lib/planner/speed";
import { buildRoadmap } from "@/lib/planner/roadmap";
import { gradeMcq, quizNext, quizScore, qKey } from "@/lib/tests/quiz";
import { testCalendar, type CalendarInput } from "@/lib/tests/calendar";
import { pickFrom, WORK_STYLE, APTITUDE, WORK_SIM } from "@/lib/tests/banks";
import { scoreOa, shuffleOptions } from "@/lib/tests/service";
import { csOverall } from "@/lib/tests/cs";
import { computeReadiness } from "@/lib/readiness";
import { claudeHistory, geminiCitations, textAndCitations } from "@/lib/ai/mentor";

const solve = (o: Partial<SolveEvidence> = {}): SolveEvidence => ({ step: "Binary Search", level: "Medium", minutes: 30, selfRating: "EASY", hintsUsed: 0, firstTryAC: true, ...o });

describe("learning-speed model", () => {
  it("needs enough evidence before judging", () => {
    const [t] = learningSpeed([solve(), solve()], [], []);
    expect(t.evidence).toBeLessThan(MIN_EVIDENCE + 3);
    expect(learningSpeed([solve()], [], [])[0].strength).toBeNull();
  });

  it("fast, clean, retained → STRONG with a time factor below 1", () => {
    const solves = Array.from({ length: 6 }, () => solve({ minutes: 15 }));
    const [t] = learningSpeed(solves, [{ step: "Binary Search", result: "RECALLED" }, { step: "Binary Search", result: "RECALLED" }], [{ step: "Binary Search", solved: true }]);
    expect(t.strength).toBe("STRONG");
    expect(t.timeRatio).toBeCloseTo(0.5);
    expect(t.timeFactor!).toBeLessThan(1);
    expect(t.perHour).toBeCloseTo(4);
  });

  it("slow, needs solutions, forgets → WEAK with notes and a factor above 1", () => {
    const solves = Array.from({ length: 5 }, () => solve({ step: "DP", minutes: 75, selfRating: "NEEDED_SOLUTION", firstTryAC: false }));
    const [t] = learningSpeed(solves, Array.from({ length: 3 }, () => ({ step: "DP", result: "FORGOT" as const })), [{ step: "DP", solved: false }]);
    expect(t.strength).toBe("WEAK");
    expect(t.timeFactor!).toBeGreaterThan(1.3);
    expect(t.notes.join(" ")).toMatch(/slower|help|retains|tests|first-try/);
  });

  it("ignores absurd timings", () => {
    const [t] = learningSpeed([solve({ minutes: 600 }), solve({ minutes: 1 }), solve({ minutes: 30 })], [], []);
    expect(t.timed).toBe(1);
  });

  it("sorts weakest first", () => {
    const out = learningSpeed([...Array.from({ length: 5 }, () => solve({ step: "A", minutes: 15 })), ...Array.from({ length: 5 }, () => solve({ step: "B", minutes: 80, selfRating: "STRUGGLED" }))], [], []);
    expect(out[0].step).toBe("B");
  });

  it("the roadmap plans a measured-slow step longer than the same step at default speed", () => {
    const base = {
      start: new Date("2026-12-14T00:00:00+05:30"),
      seasonStart: new Date("2027-04-15T00:00:00+05:30"),
      hoursPerDay: 4,
      cs: [],
      project: [],
      measuredPerWeek: null,
      unrevised: 0,
    };
    const step = { order: 1, title: "DP", easy: 0, medium: 20, hard: 0, strength: "OK" as const };
    const a = buildRoadmap({ ...base, steps: [step] } as Parameters<typeof buildRoadmap>[0]);
    const b = buildRoadmap({ ...base, steps: [{ ...step, timeFactor: 1.6 }] } as Parameters<typeof buildRoadmap>[0]);
    const weeks = (r: ReturnType<typeof buildRoadmap>) => new Set(r.items.filter((i) => i.topic === "DP" && i.track === "DSA").map((i) => i.weekIndex)).size;
    expect(weeks(b)).toBeGreaterThanOrEqual(weeks(a));
    expect(b.summary.dsa.neededHours).toBeCloseTo(a.summary.dsa.neededHours * 1.6, 0);
  });
});

describe("quiz grading and review", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  const days = (d: Date | null) => (d ? Math.round((d.getTime() - now.getTime()) / 86400e3) : null);

  it("grades MCQs by index", () => {
    expect(gradeMcq("2", "2")).toBe("RIGHT");
    expect(gradeMcq("2", "1")).toBe("WRONG");
    expect(gradeMcq("0", "")).toBe("WRONG");
    expect(gradeMcq("0", undefined)).toBe("WRONG");
  });

  it("wrong → 3 days, partial → 7, right on a fresh question → nothing", () => {
    expect(days(quizNext({ srStage: 0, nextReviewAt: null }, "WRONG", now).nextReviewAt)).toBe(3);
    expect(days(quizNext({ srStage: 0, nextReviewAt: null }, "PARTIAL", now).nextReviewAt)).toBe(7);
    expect(quizNext({ srStage: 0, nextReviewAt: null }, "RIGHT", now).nextReviewAt).toBeNull();
  });

  it("right answers climb the ladder and graduate", () => {
    let s = quizNext({ srStage: 0, nextReviewAt: null }, "WRONG", now);
    const seen: (number | null)[] = [];
    for (let i = 0; i < 5; i++) {
      s = quizNext(s, "RIGHT", now);
      seen.push(days(s.nextReviewAt));
    }
    expect(seen).toEqual([7, 21, 21, 45, null]);
  });

  it("scores partial as half", () => {
    expect(quizScore(["RIGHT", "PARTIAL", "WRONG", "RIGHT"])).toBe(0.625);
    expect(quizScore([])).toBe(0);
  });

  it("dedupes questions by normalised text", () => {
    expect(qKey("What is a  Deadlock?")).toBe(qKey("what is a deadlock"));
  });

  it("CS overall averages measured core subjects only", () => {
    expect(csOverall({ OOPS: 0.8, DBMS: 0.4, OS: null, CN: null, SQL: 1 })).toBeCloseTo(0.6);
    expect(csOverall({ OOPS: null })).toBeNull();
  });
});

describe("test calendar", () => {
  const base: CalendarInput = {
    today: "2026-12-16", // Wednesday
    seasonStart: "2027-04-15",
    roadmapStart: "2026-12-14",
    stepTests: [],
    lastMixed: null,
    quizSubjects: [],
    dueQuizItems: 0,
    lastOa: { AMAZON: null, FINTECH: null },
  };

  it("puts a roadmap step test on that week's Saturday", () => {
    const ev = testCalendar({ ...base, stepTests: [{ weekIndex: 0, stepId: 7, topic: "Binary Search", target: "step test", doneSinceWeekStart: false }] });
    expect(ev.find((e) => e.kind === "STEP")).toMatchObject({ date: "2026-12-19", start: { type: "step", stepId: 7 } });
    expect(testCalendar({ ...base, stepTests: [{ weekIndex: 0, stepId: 7, topic: "x", target: "", doneSinceWeekStart: true }] }).some((e) => e.kind === "STEP")).toBe(false);
  });

  it("mixed test every 14 days; overdue ones land today", () => {
    const ev = testCalendar({ ...base, lastMixed: "2026-11-20" }).filter((e) => e.kind === "MIXED");
    expect(ev[0]).toMatchObject({ date: "2026-12-16", overdue: true });
    expect(ev[1].date).toBe("2026-12-30");
  });

  it("weekly quiz for started subjects; review when items are due", () => {
    const ev = testCalendar({ ...base, quizSubjects: [{ subject: "OS", label: "Operating Systems", lastQuiz: "2026-12-12" }], dueQuizItems: 3 });
    expect(ev.filter((e) => e.kind === "QUIZ").map((e) => e.date)).toEqual(["2026-12-19", "2026-12-26", "2027-01-02", "2027-01-09"]);
    expect(ev.find((e) => e.kind === "REVIEW")?.date).toBe("2026-12-16");
  });

  it("no OA sims before the 6-week window; weekly Sat/Sun inside it", () => {
    expect(testCalendar(base).some((e) => e.kind === "OA")).toBe(false);
    const ev = testCalendar({ ...base, today: "2027-03-10", roadmapStart: null }).filter((e) => e.kind === "OA");
    expect(ev[0]).toMatchObject({ date: "2027-03-13", start: { oa: "AMAZON" } });
    expect(ev.find((e) => e.start.type === "oa" && e.start.oa === "FINTECH")?.date).toBe("2027-03-14");
  });

  it("first mixed test without a roadmap: 3 days out once something is solved", () => {
    expect(testCalendar({ ...base, roadmapStart: null }).some((e) => e.kind === "MIXED")).toBe(false);
    expect(testCalendar({ ...base, roadmapStart: null, hasSolved: true }).find((e) => e.kind === "MIXED")?.date).toBe("2026-12-19");
  });

  it("nothing past the season start", () => {
    const ev = testCalendar({ ...base, today: "2027-04-10", seasonStart: "2027-04-15", lastMixed: "2027-04-01" });
    expect(ev.every((e) => e.date <= "2027-04-15")).toBe(true);
  });
});

describe("OA simulation", () => {
  it("weights coding 60% and caps the score when no problem passes", () => {
    const full = scoreOa([{ problemId: 1, result: "SOLVED", minutes: 30 }, { problemId: 2, result: "PARTIAL", minutes: 40 }], [{ key: "a", right: 8, total: 10 }]);
    expect(full.score).toBeCloseTo(0.6 * 0.75 + 0.4 * 0.8);
    const zero = scoreOa([{ problemId: 1, result: "NOT", minutes: null }, { problemId: 2, result: "NOT", minutes: null }], [{ key: "a", right: 10, total: 10 }]);
    expect(zero.score).toBeLessThanOrEqual(0.3);
  });

  it("picks distinct items, deterministic per seed, different across seeds", () => {
    const a = pickFrom(WORK_STYLE, 10, 1);
    expect(new Set(a.map((x) => x.id)).size).toBe(10);
    expect(pickFrom(WORK_STYLE, 10, 1).map((x) => x.id)).toEqual(a.map((x) => x.id));
    expect(pickFrom(APTITUDE, 10, 2).map((x) => x.id)).not.toEqual(pickFrom(APTITUDE, 10, 3).map((x) => x.id));
  });

  it("shuffling options keeps the right answer and moves it around", () => {
    const positions = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const sh = shuffleOptions(APTITUDE[0], seed);
      expect(sh.options[sh.answer]).toBe(APTITUDE[0].options[APTITUDE[0].answer]);
      expect([...sh.options].sort()).toEqual([...APTITUDE[0].options].sort());
      positions.add(sh.answer);
    }
    expect(positions.size).toBeGreaterThan(1);
  });

  it("bank answers point at real options", () => {
    for (const it of [...WORK_STYLE, ...WORK_SIM, ...APTITUDE]) expect(it.answer).toBeLessThan(it.options.length);
  });
});

describe("readiness with tests", () => {
  const input = { a2zTotal: 100, a2zSolved: 50, a2zRevised: 20, stepCoverage: [{ title: "A", solved: 0.7 }], contestRating: 1600, milestonesTotal: 4, milestonesVerified: 1 };
  it("weights sum to 1 for every tier", () => {
    for (const t of ["AMAZON", "PRODUCT", "FINTECH", "STARTUP"] as const) {
      const r = computeReadiness(t, { ...input, csScore: 1, tests: { recent: 1, count: 1, oa: { AMAZON: 1, FINTECH: 1 } } });
      expect(r.components.reduce((a, c) => a + c.weight, 0)).toBeCloseTo(1);
    }
  });
  it("explains unmeasured CS and tests, and uses the tier's OA kind", () => {
    const r = computeReadiness("AMAZON", { ...input, csScore: null });
    expect(r.components.find((c) => c.key === "cs")?.note).toMatch(/quiz/);
    expect(r.components.find((c) => c.key === "tests")?.value).toBe(0);
    const f = computeReadiness("FINTECH", { ...input, csScore: 0.5, csBySubject: { OOPS: 0.5, DBMS: null }, tests: { recent: 0.5, count: 2, oa: { AMAZON: 0, FINTECH: 1 } } });
    expect(f.components.find((c) => c.key === "tests")?.value).toBeCloseTo(0.75);
    expect(f.components.find((c) => c.key === "cs")?.note).toContain("OOPS 50%");
  });
});

describe("mentor chat plumbing", () => {
  it("replays Claude turns exactly and appends the new user turn", () => {
    const assistant = [{ role: "assistant", content: [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: "Haan bhai" }] }];
    const msgs = claudeHistory(
      [
        { role: "USER", text: "hi", apiJson: '<data as_of="2026-12-16">{}</data>\n\nhi', provider: null },
        { role: "ASSISTANT", text: "Haan bhai", apiJson: JSON.stringify(assistant), provider: "claude" },
        { role: "ASSISTANT", text: "from gemini", apiJson: null, provider: "gemini" },
      ],
      "next",
    );
    expect(msgs[0]).toEqual({ role: "user", content: '<data as_of="2026-12-16">{}</data>\n\nhi' });
    expect(msgs[1]).toEqual(assistant[0]);
    expect(msgs[2]).toEqual({ role: "assistant", content: "from gemini" });
    expect(msgs.at(-1)).toEqual({ role: "user", content: "next" });
  });

  it("collects web citations from Claude text blocks", () => {
    const r = textAndCitations([
      { type: "text", text: "A ", citations: [{ type: "web_search_result_location", url: "https://a.com", title: "A", cited_text: "", encrypted_index: "" }] },
      { type: "text", text: "B", citations: null },
    ] as unknown as Parameters<typeof textAndCitations>[0]);
    expect(r.text).toBe("A B");
    expect(r.citations).toEqual([{ url: "https://a.com", title: "A" }]);
  });

  it("collects Gemini url_citation annotations, deduped, web links only", () => {
    const it = {
      steps: [
        { type: "model_output", content: [{ type: "text", text: "x", annotations: [{ type: "url_citation", url: "https://b.com", title: "B" }, { type: "url_citation", url: "https://b.com", title: "B" }, { type: "url_citation", url: "javascript:alert(1)" }] }] },
        { type: "google_search_call" },
      ],
    };
    expect(geminiCitations(it)).toEqual([{ url: "https://b.com", title: "B" }]);
  });
});
