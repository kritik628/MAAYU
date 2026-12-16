import { describe, expect, it } from "vitest";
import { companyBoost, lpCoverage, mockSchedule, mocksPerWeek, nextKind, overallScore, MOCK_KINDS, type MockKind } from "@/lib/mocks/core";
import { checkResume, dayBeforeChecklist, eligibility } from "@/lib/placement/core";
import { buildDailyPlan, type DailyInput } from "@/lib/planner/daily";
import { computeReadiness } from "@/lib/readiness";
import { interviewerSystem, mockUserContent } from "@/lib/ai/mock";
import { MockScorecard } from "@/lib/ai/senior";

describe("mock scoring", () => {
  it("averages only the dimensions the round tests, 1–5 → 0..1", () => {
    expect(overallScore("DSA", { problemSolving: 5, communication: 3, codeQuality: 4, csDepth: 1 })).toBeCloseTo(0.75);
    expect(overallScore("BEHAVIORAL", { problemSolving: null, communication: 3, codeQuality: null, csDepth: null })).toBeCloseTo(0.5);
    expect(overallScore("CS", { problemSolving: null, communication: null, codeQuality: null, csDepth: null })).toBeNull();
  });
  it("the scorecard schema accepts nulls for untested dimensions", () => {
    const ok = MockScorecard.safeParse({
      problemSolving: null, communication: 4, codeQuality: null, csDepth: 3, verdict: "lean_hire", summary: "s", strengths: [], fixes: ["f"], answerNotes: "", followUp: { title: "t", detail: "d", minutes: 45 },
    });
    expect(ok.success).toBe(true);
  });
});

describe("mock cadence", () => {
  it("is occasional early and 3 a week in the final month", () => {
    expect(mocksPerWeek(120)).toBe(0.5);
    expect(mocksPerWeek(70)).toBe(1);
    expect(mocksPerWeek(40)).toBe(2);
    expect(mocksPerWeek(20)).toBe(3);
  });

  it("picks the most owed round: never-done DSA first, then rotates", () => {
    expect(nextKind([])).toBe("DSA");
    const k = nextKind([{ kind: "DSA", daysAgo: 1, overall: 0.7 }]);
    expect(k).not.toBe("DSA");
    // a weak recent round comes back sooner
    expect(nextKind([{ kind: "DSA", daysAgo: 20, overall: 0.3 }, { kind: "PROJECT", daysAgo: 25, overall: 0.8 }, { kind: "CS", daysAgo: 30, overall: 0.8 }, { kind: "BEHAVIORAL", daysAgo: 30, overall: 0.8 }, { kind: "LLD", daysAgo: 30, overall: 0.8 }, { kind: "HR", daysAgo: 30, overall: 0.8 }])).toBe("DSA");
  });

  it("company boost favours LPs for Amazon, CS for fintech", () => {
    // DSA still comes first from scratch; right after it, Amazon gets the LP round
    expect(nextKind([], companyBoost("Amazon", "AMAZON"))).toBe("DSA");
    expect(nextKind([{ kind: "DSA", daysAgo: 0, overall: 0.6 }], companyBoost("Amazon", "AMAZON"))).toBe("BEHAVIORAL");
    expect(nextKind([{ kind: "DSA", daysAgo: 0, overall: 0.6 }])).toBe("PROJECT");
    expect(companyBoost("Arcesium", "FINTECH").CS).toBeGreaterThan(1);
  });

  it("schedules more often as the season nears, with real-person mocks in the final month", () => {
    const early = mockSchedule({ today: "2026-12-16", seasonStart: "2027-04-15", history: [], companies: [] });
    const late = mockSchedule({ today: "2027-03-20", seasonStart: "2027-04-15", history: [], companies: [] });
    expect(early.length).toBeLessThanOrEqual(3);
    expect(late.length).toBeGreaterThanOrEqual(7);
    expect(late.some((s) => s.human)).toBe(true);
    expect(early.some((s) => s.human)).toBe(false);
    for (const s of [...early, ...late]) expect(MOCK_KINDS[s.kind]).toBeTruthy();
  });

  it("marks a missed mock overdue and tailors to a company interview within 2 weeks", () => {
    const s = mockSchedule({ today: "2027-01-20", seasonStart: "2027-04-15", history: [{ date: "2027-01-01", kind: "DSA", overall: 0.6 }], companies: [{ id: 7, name: "Amazon", tier: "AMAZON", date: "2027-01-28" }] });
    expect(s[0].date).toBe("2027-01-20");
    expect(s[0].overdue).toBe(true);
    expect(s[0].companyId).toBe(7);
    expect(s[0].kind).toBe("BEHAVIORAL");
  });

  it("adds a tailored mock before an interview the cadence would miss", () => {
    const s = mockSchedule({ today: "2026-12-16", seasonStart: "2027-04-15", history: [{ date: "2026-12-16", kind: "DSA", overall: 0.5 }], companies: [{ id: 1, name: "Amazon", tier: "AMAZON", date: "2026-12-21", event: "INTERVIEW" }, { id: 2, name: "Uber", tier: "PRODUCT", date: "2026-12-18", event: "OA" }] });
    const pre = s.find((x) => x.date === "2026-12-19")!;
    expect(pre.companyId).toBe(1);
    expect(pre.kind).toBe("BEHAVIORAL");
    expect(s.filter((x) => x.companyId === 2)).toHaveLength(0); // OAs get OA sims, not mocks
    expect(s.map((x) => x.date)).toEqual([...s.map((x) => x.date)].sort());
  });

  it("never schedules past the season start", () => {
    const s = mockSchedule({ today: "2027-04-10", seasonStart: "2027-04-15", history: [], companies: [] });
    expect(s.every((x) => x.date <= "2027-04-15")).toBe(true);
  });
});

describe("STAR coverage", () => {
  it("counts only complete stories", () => {
    const c = lpCoverage([{ principles: ["ownership", "deliver"], complete: true }, { principles: ["ownership"], complete: false }]);
    expect(c.find((x) => x.key === "ownership")!.stories).toBe(1);
    expect(c.find((x) => x.key === "customer")!.stories).toBe(0);
  });
});

describe("placement", () => {
  it("eligibility from CGPA and cutoff", () => {
    expect(eligibility(8.1, 7.5)).toBe("ELIGIBLE");
    expect(eligibility(7.6, 7.5)).toBe("BORDERLINE");
    expect(eligibility(7.2, 7.5)).toBe("NOT_ELIGIBLE");
    expect(eligibility(null, 7.5)).toBe("UNKNOWN");
  });

  const ck = (over: Partial<Parameters<typeof dayBeforeChecklist>[0]> = {}) =>
    dayBeforeChecklist({ event: "OA", company: "Amazon", tier: "AMAZON", companyId: 1, researched: false, unverifiedClaims: 0, storiesMissing: 0, hrUnanswered: 0, weakTopics: [], ...over });

  it("day-before checklists differ for OA and interview", () => {
    const oa = ck().map((i) => i.key);
    expect(oa).toContain("workstyle");
    expect(oa).toContain("research");
    expect(oa).not.toContain("resume");
    const iv = ck({ event: "INTERVIEW", researched: true, unverifiedClaims: 2, storiesMissing: 3 });
    expect(iv.map((i) => i.key)).toEqual(expect.arrayContaining(["resume", "claims", "lp", "pattern", "sleep"]));
    expect(iv.find((i) => i.key === "lp")!.text).toContain("3 core");
    expect(ck({ company: "Arcesium", tier: "FINTECH" }).map((i) => i.key)).toContain("csmcq");
  });

  const ms = [
    { key: "react-frontend", title: "React frontend", resumeClaim: "React frontend for service selection, barber selection and booking summary.", status: "VERIFIED" },
    { key: "booking-concurrency", title: "Booking engine", resumeClaim: "Concurrency-safe booking engine using PostgreSQL transactions and exclusion constraints; 30 simultaneous requests for one slot → exactly 1 confirmed + 29 HTTP 409.", status: "NOT_STARTED" },
    { key: "razorpay", title: "Payments", resumeClaim: "Razorpay payments (test mode) with server-side signature verification and idempotent webhook handling.", status: "DONE" },
    { key: "docker-ci", title: "Docker + CI", resumeClaim: "Dockerised, CI via GitHub Actions.", status: "NOT_STARTED" },
  ];
  const resume = `Kritik Aggarwal
github.com/x · linkedin.com/in/x
Education: B.Tech, Delhi Technological University, CGPA 8.2
BarberBook
• Built a React frontend for service and barber selection with a booking summary
• Designed a concurrency-safe booking engine with Postgres exclusion constraints (30 parallel requests → 1 booking, 29 × 409)
• Integrated Razorpay with webhook signature checks
Skills: C++, JavaScript, SQL`;

  it("resume check flags unverified claims, harder close to the season", () => {
    const far = checkResume(resume, ms, 90);
    const by = (k: string, r = far) => r.claims.find((c) => c.key === k)!;
    expect(by("react-frontend").onResume).toBe(true);
    expect(by("react-frontend").level).toBe("ok");
    expect(by("booking-concurrency").onResume).toBe(true);
    expect(by("booking-concurrency").level).toBe("bad");
    expect(by("razorpay").level).toBe("warn");
    expect(by("docker-ci").onResume).toBe(false);
    expect(by("docker-ci").level).toBe("ok");
    const close = checkResume(resume, ms, 20);
    expect(by("razorpay", close).level).toBe("bad");
    expect(by("booking-concurrency", close).message).toMatch(/Remove it or reword/);
  });

  it("resume lints catch missing links and over-length", () => {
    const r = checkResume("Some Name\nworked on various things etc.\n" + "word ".repeat(800), ms, 90);
    const msgs = r.lints.map((l) => l.message).join(" | ");
    expect(msgs).toMatch(/GitHub/);
    expect(msgs).toMatch(/one page/);
    expect(msgs).toMatch(/Weak phrasing/);
  });
});

describe("planner: mock follow-ups", () => {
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
    newProblems: [1, 2, 3, 4, 5].map((id) => ({ problemId: id, title: `P${id}`, url: "https://x", level: "Medium" as const, step: "Arrays", weak: false })),
    cs: null,
    project: null,
    ...over,
  });
  const fu = (id: number) => ({ kind: "PREP" as const, title: `Mock follow-up: F${id}`, url: "/mocks", minutes: 45, topic: `followup:${id}` });

  it("schedules one follow-up a day, before new problems", () => {
    const p = buildDailyPlan(base({ prep: [fu(1), fu(2)] }));
    const prep = p.items.filter((i) => i.kind === "PREP");
    expect(prep).toHaveLength(1);
    expect(prep[0].topic).toBe("followup:1");
    expect(p.items.findIndex((i) => i.kind === "PREP")).toBeLessThan(p.items.findIndex((i) => i.kind === "DSA_NEW"));
  });

  it("a carried follow-up goes first; none on contest days", () => {
    const p = buildDailyPlan(base({ prep: [fu(1)], carry: [{ ...fu(3), carryCount: 1 }] }));
    expect(p.items.filter((i) => i.kind === "PREP").map((i) => i.topic)).toEqual(["followup:3"]);
    const c = buildDailyPlan(base({ prep: [fu(1)], contests: [{ contestId: 1, name: "Weekly", url: "https://x", minutes: 90, startLabel: "8 am" }] }));
    expect(c.items.some((i) => i.kind === "PREP")).toBe(false);
  });
});

describe("readiness with mocks", () => {
  it("counts mock interviews and says so when there are none", () => {
    const full = { a2zTotal: 100, a2zSolved: 100, a2zRevised: 100, stepCoverage: [{ title: "Arrays", solved: 1 }], contestRating: 2000, milestonesTotal: 4, milestonesVerified: 4, csScore: 1, tests: { recent: 1, count: 3, oa: { AMAZON: 1, FINTECH: 1 } } };
    const r = computeReadiness("AMAZON", full);
    expect(r.score).toBe(90);
    expect(computeReadiness("AMAZON", { ...full, mocks: { recent: 0.5, count: 2, humans: 0 } }).score).toBe(95);
    const m = r.components.find((c) => c.key === "mocks")!;
    expect(m.value).toBe(0);
    expect(m.note).toMatch(/no mock interviews yet/);
    const sum = r.components.reduce((a, c) => a + c.weight, 0);
    expect(sum).toBeCloseTo(1);
  });
});

describe("interviewer prompt", () => {
  it("is fixed per round, includes the setup, and tags elapsed time", () => {
    const sys = interviewerSystem({ kind: "PROJECT", minutes: 30, language: "C++", project: [{ milestone: "Booking", claim: "30 requests → 1 booking", status: "NOT_STARTED" }], questionPool: ["How do you prevent double booking?"] });
    expect(sys).toContain("NOT_STARTED");
    expect(sys).toContain("double booking");
    expect(sys).toContain("That's the end of the interview.");
    const dsa = interviewerSystem({ kind: "DSA", minutes: 45, language: "C++", problem: { title: "Koko Eating Bananas", url: null, difficulty: "Medium", step: "Binary search" }, company: { name: "Amazon", tier: "AMAZON", process: "2 coding rounds" } });
    expect(dsa).toContain("Koko Eating Bananas");
    expect(dsa).toContain("Amazon");
    expect(mockUserContent("hi", 12, 45)).toBe("[elapsed 12 of 45 min]\n\nhi");
    for (const k of Object.keys(MOCK_KINDS) as MockKind[]) expect(interviewerSystem({ kind: k, minutes: 30, language: "C++" }).length).toBeGreaterThan(500);
  });
});
