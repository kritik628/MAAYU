/** Mock interviews: round definitions, scoring, cadence. Pure. */

export type MockKind = "DSA" | "CS" | "PROJECT" | "BEHAVIORAL" | "LLD" | "HR";
export type Dim = "problemSolving" | "communication" | "codeQuality" | "csDepth";

export const MOCK_KINDS: Record<MockKind, { label: string; minutes: number; dims: Dim[]; blurb: string }> = {
  DSA: { label: "DSA round", minutes: 45, dims: ["problemSolving", "communication", "codeQuality"], blurb: "One unseen problem. Explain your approach before coding; expect pushback on complexity and edge cases." },
  CS: { label: "CS fundamentals", minutes: 30, dims: ["csDepth", "communication"], blurb: "Viva on OOPs, DBMS, OS, CN, weighted to your weak subjects." },
  PROJECT: { label: "Project deep-dive", minutes: 30, dims: ["csDepth", "communication", "problemSolving"], blurb: "Grilled on BarberBook: design choices, failure cases, every resume claim." },
  BEHAVIORAL: { label: "Behavioural / Amazon LPs", minutes: 30, dims: ["communication"], blurb: "Leadership Principle questions; checks your STAR stories for specifics and results." },
  LLD: { label: "LLD / machine coding", minutes: 60, dims: ["problemSolving", "codeQuality", "communication"], blurb: "Design classes and APIs for a system, then code the core." },
  HR: { label: "HR round", minutes: 20, dims: ["communication"], blurb: "Tell me about yourself, why us, strengths, relocation… calm and honest." },
};

export const DIM_LABEL: Record<Dim, string> = {
  problemSolving: "Problem solving",
  communication: "Communication",
  codeQuality: "Code quality",
  csDepth: "CS depth",
};

export interface Scores {
  problemSolving: number | null;
  communication: number | null;
  codeQuality: number | null;
  csDepth: number | null;
}

/** 0..1 from the dimensions this round measures (1–5 each). Unmeasured dimensions don't count. */
export function overallScore(kind: MockKind, s: Scores): number | null {
  const vals = MOCK_KINDS[kind].dims.map((d) => s[d]).filter((v): v is number => v != null);
  if (!vals.length) return null;
  return (vals.reduce((a, b) => a + b, 0) / vals.length - 1) / 4;
}

// ───────── cadence ─────────

/** Mocks per week by how far the season is: occasional early, 2–3 a week in the final month. */
export function mocksPerWeek(daysLeft: number): number {
  if (daysLeft > 84) return 0.5;
  if (daysLeft > 56) return 1;
  if (daysLeft > 28) return 2;
  return 3;
}

/** How often each round comes up (DSA most). */
const KIND_WEIGHT: Record<MockKind, number> = { DSA: 3, PROJECT: 2, CS: 1.5, BEHAVIORAL: 1.5, LLD: 1, HR: 0.5 };

/**
 * Which round to do next: the one most "owed" given how often it should come up, how long since
 * it was last done, and how badly it went last time.
 */
export function nextKind(history: { kind: MockKind; daysAgo: number; overall: number | null }[], boost: Partial<Record<MockKind, number>> = {}): MockKind {
  let best: MockKind = "DSA";
  let bestScore = -Infinity;
  for (const k of Object.keys(MOCK_KINDS) as MockKind[]) {
    const last = history.filter((h) => h.kind === k).sort((a, b) => a.daysAgo - b.daysAgo)[0];
    const since = last ? last.daysAgo : 60;
    const weak = last?.overall != null && last.overall < 0.5 ? 1.5 : 1;
    const score = KIND_WEIGHT[k] * Math.min(since, 60) * weak * (boost[k] ?? 1);
    if (score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

/** Rounds a company is known for (used to bias mocks before its interview). */
export function companyBoost(name: string, tier: string): Partial<Record<MockKind, number>> {
  if (/amazon/i.test(name)) return { BEHAVIORAL: 3, DSA: 2 };
  if (tier === "FINTECH") return { CS: 2.5, DSA: 1.5 };
  if (tier === "STARTUP") return { PROJECT: 2.5, LLD: 2 };
  return { DSA: 2, LLD: 1.5 };
}

// ───────── question banks ─────────

export const LLD_PROMPTS = [
  "Parking lot: multiple floors, vehicle sizes, tickets and payment.",
  "BookMyShow-style movie ticket booking with seat locking.",
  "Splitwise: groups, expenses split equally/exactly/by percent, simplify debts.",
  "Rate limiter library supporting fixed window and token bucket, per user.",
  "LRU cache with O(1) get/put, then make it thread-safe.",
  "Elevator system for a building with N lifts.",
  "Snake and ladder game for N players.",
  "In-memory key-value store with TTL and transactions.",
  "Food delivery order lifecycle (restaurant, rider, customer) with state transitions.",
  "Library management: members, loans, holds and fines.",
  "Logger framework with levels, sinks and formatting.",
  "Barbershop booking (your own domain): shops, barbers, services, slot booking without double booking.",
];

export const HR_QUESTIONS: { key: string; q: string; tip: string }[] = [
  { key: "intro", q: "Tell me about yourself.", tip: "60–90 seconds: who you are, the one project with a number, why this role. Not your whole CV." },
  { key: "why-company", q: "Why do you want to join us?", tip: "Something specific about their product or engineering, tied to what you've built." },
  { key: "strengths", q: "What are your strengths?", tip: "Two, each with a short proof from real work." },
  { key: "weakness", q: "What is your biggest weakness?", tip: "A real one you're fixing, with what you changed. Procrastination with the system you built against it works." },
  { key: "five-years", q: "Where do you see yourself in five years?", tip: "Growing as an engineer here: owning systems, mentoring. Not 'MBA' or 'my own startup' at a campus interview." },
  { key: "failure", q: "Tell me about a failure.", tip: "Own it, what you learned, what you do differently now." },
  { key: "conflict", q: "Tell me about a conflict in a team.", tip: "Disagreement on a decision, how you used data, the outcome." },
  { key: "why-hire", q: "Why should we hire you?", tip: "Skills match + evidence + attitude, in 3 sentences." },
  { key: "relocate", q: "Are you open to relocation and any location?", tip: "Have a clear, honest answer before the day." },
  { key: "higher-studies", q: "Are you planning higher studies?", tip: "Be honest but show commitment to the role." },
  { key: "other-offers", q: "Do you have other offers? Which would you choose?", tip: "Honest, polite, no games." },
  { key: "pressure", q: "How do you handle pressure and deadlines?", tip: "A real example with what you did." },
  { key: "questions", q: "Do you have any questions for us?", tip: "Always ask 1–2: team, onboarding, what success looks like in 6 months." },
];

export const LEADERSHIP_PRINCIPLES: { key: string; name: string }[] = [
  { key: "customer", name: "Customer Obsession" },
  { key: "ownership", name: "Ownership" },
  { key: "invent", name: "Invent and Simplify" },
  { key: "right", name: "Are Right, A Lot" },
  { key: "learn", name: "Learn and Be Curious" },
  { key: "hire", name: "Hire and Develop the Best" },
  { key: "standards", name: "Insist on the Highest Standards" },
  { key: "big", name: "Think Big" },
  { key: "bias", name: "Bias for Action" },
  { key: "frugality", name: "Frugality" },
  { key: "trust", name: "Earn Trust" },
  { key: "deep", name: "Dive Deep" },
  { key: "backbone", name: "Have Backbone; Disagree and Commit" },
  { key: "deliver", name: "Deliver Results" },
  { key: "employer", name: "Strive to be Earth's Best Employer" },
  { key: "responsibility", name: "Success and Scale Bring Broad Responsibility" },
];

/** LPs campus interviews ask most; aim for 2 stories each. */
export const CORE_LPS = ["customer", "ownership", "deep", "bias", "deliver", "learn", "backbone", "invent"];

/** Coverage of the core LPs by your STAR stories. A story counts only if all four parts are filled in. */
export function lpCoverage(stories: { principles: string[]; complete: boolean }[]) {
  return CORE_LPS.map((k) => ({
    key: k,
    name: LEADERSHIP_PRINCIPLES.find((p) => p.key === k)!.name,
    stories: stories.filter((s) => s.complete && s.principles.includes(k)).length,
  }));
}

// ───────── schedule ─────────

export interface MockSlot {
  date: string; // ymd
  kind: MockKind;
  human: boolean;
  companyId: number | null;
  company: string | null;
  overdue: boolean;
}

const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const diff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400e3);

/**
 * Upcoming mocks: spacing from mocksPerWeek (by days left at each slot), round from nextKind, biased
 * towards a company's style when its OA/interview is within 2 weeks. In the final month every third
 * mock should be with a real person.
 */
export function mockSchedule(input: {
  today: string;
  seasonStart: string;
  history: { date: string; kind: MockKind; overall: number | null }[];
  companies: { id: number; name: string; tier: string; date: string; event?: "OA" | "INTERVIEW" }[];
  horizonDays?: number;
}): MockSlot[] {
  const end = [addDays(input.today, input.horizonDays ?? 28), input.seasonStart].sort()[0];
  const hist = input.history.map((h) => ({ ...h }));
  const last = hist.map((h) => h.date).sort().at(-1);
  const gap = (d: string) => Math.max(2, Math.round(7 / mocksPerWeek(diff(input.seasonStart, d))));
  let d = last ? addDays(last, gap(last)) : addDays(input.today, 1);
  const out: MockSlot[] = [];
  let finalMonthCount = hist.filter((h) => diff(input.seasonStart, h.date) <= 28).length;
  for (let i = 0; i < 20 && d <= end; i++) {
    const date = d < input.today ? input.today : d;
    const soon = input.companies.filter((c) => c.event !== "OA" && c.date >= date && diff(c.date, date) <= 14).sort((a, b) => a.date.localeCompare(b.date))[0];
    const kind = nextKind(
      hist.map((h) => ({ kind: h.kind, daysAgo: diff(date, h.date), overall: h.overall })),
      soon ? companyBoost(soon.name, soon.tier) : {},
    );
    const finalMonth = diff(input.seasonStart, date) <= 28;
    const human = finalMonth && finalMonthCount % 3 === 2;
    if (finalMonth) finalMonthCount++;
    out.push({ date, kind, human, companyId: soon?.id ?? null, company: soon?.name ?? null, overdue: d < input.today });
    hist.push({ date, kind, overall: null });
    d = addDays(date, gap(date));
  }
  // Every interview gets a tailored mock in the week before it (2 days before, or today).
  for (const c of input.companies.filter((c) => c.event === "INTERVIEW" && c.date > input.today).sort((a, b) => a.date.localeCompare(b.date))) {
    if (out.some((s) => s.date < c.date && diff(c.date, s.date) <= 7)) {
      const s = out.find((s) => s.date < c.date && diff(c.date, s.date) <= 7)!;
      if (!s.human) Object.assign(s, { companyId: c.id, company: c.name });
      continue;
    }
    const date = [addDays(c.date, -2), input.today].sort().at(-1)!;
    const kind = nextKind(hist.map((h) => ({ kind: h.kind, daysAgo: diff(date, h.date), overall: h.overall })), companyBoost(c.name, c.tier));
    out.push({ date, kind, human: false, companyId: c.id, company: c.name, overdue: false });
    hist.push({ date, kind, overall: null });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
