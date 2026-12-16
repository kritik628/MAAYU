/** Test calendar: what's coming and when. Pure (dates are IST yyyy-mm-dd strings). */

export type TestKind = "STEP" | "MIXED" | "QUIZ" | "REVIEW" | "OA" | "MOCK" | "COMPANY";

export interface CalendarEvent {
  date: string;
  kind: TestKind;
  title: string;
  detail: string;
  /** what the Start button does */
  start:
    | { type: "step"; stepId: number }
    | { type: "mixed" }
    | { type: "quiz"; subject: string }
    | { type: "oa"; oa: "AMAZON" | "FINTECH" }
    | { type: "mock"; kind: "DSA" | "CS" | "PROJECT" | "BEHAVIORAL" | "LLD" | "HR"; companyId: number | null }
    | { type: "link"; href: string; label: string };
  overdue: boolean;
}

export interface CalendarInput {
  today: string;
  seasonStart: string;
  roadmapStart: string | null;
  /** roadmap TEST rows: the week they're planned in (0-based) and the step */
  stepTests: { weekIndex: number; stepId: number | null; topic: string; target: string; doneSinceWeekStart: boolean }[];
  lastMixed: string | null;
  /** any problem solved yet (a mixed test needs covered topics) */
  hasSolved?: boolean;
  /** subjects you've started (CS sessions done, or a BarberBook milestone under way) with the last quiz date */
  quizSubjects: { subject: string; label: string; lastQuiz: string | null }[];
  dueQuizItems: number;
  lastOa: { AMAZON: string | null; FINTECH: string | null };
  horizonDays?: number;
}

export const OA_WINDOW_DAYS = 42;
export const MIXED_EVERY_DAYS = 14;
export const QUIZ_EVERY_DAYS = 7;

export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400e3);
const dow = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const onOrAfterDow = (ymd: string, d: number) => addDays(ymd, (d - dow(ymd) + 7) % 7);
const max = (a: string, b: string) => (a > b ? a : b);

export function testCalendar(i: CalendarInput): CalendarEvent[] {
  const horizon = addDays(i.today, i.horizonDays ?? 28);
  const end = i.seasonStart < horizon ? i.seasonStart : horizon;
  const out: CalendarEvent[] = [];
  const push = (e: Omit<CalendarEvent, "overdue" | "date"> & { date: string }) => {
    if (e.date > end) return;
    out.push({ ...e, date: max(e.date, i.today), overdue: e.date < i.today });
  };

  // Step tests: Saturday of the roadmap week they're planned in.
  if (i.roadmapStart) {
    for (const t of i.stepTests) {
      if (t.doneSinceWeekStart || t.stepId == null) continue;
      const weekStart = addDays(i.roadmapStart, t.weekIndex * 7);
      if (addDays(weekStart, 6) < addDays(i.today, -7)) continue; // older than a week past: the re-plan handles it
      push({ date: addDays(weekStart, 5), kind: "STEP", title: `Step test: ${t.topic}`, detail: t.target, start: { type: "step", stepId: t.stepId } });
    }
  }

  // Mixed revision test every 2 weeks.
  let mixed = i.lastMixed ? addDays(i.lastMixed, MIXED_EVERY_DAYS) : i.roadmapStart ? addDays(i.roadmapStart, MIXED_EVERY_DAYS - 1) : i.hasSolved ? addDays(i.today, 3) : null;
  if (mixed) {
    for (let k = 0; k < 4 && mixed <= end; k++) {
      push({ date: mixed, kind: "MIXED", title: "Mixed revision test", detail: "3 problems across topics done so far, weighted to weak ones; timed", start: { type: "mixed" } });
      mixed = addDays(max(mixed, i.today), MIXED_EVERY_DAYS);
    }
  }

  // Concept quizzes: weekly per subject you've started.
  for (const s of i.quizSubjects) {
    const first = s.lastQuiz ? addDays(s.lastQuiz, QUIZ_EVERY_DAYS) : i.today;
    for (let d = first, k = 0; k < 4 && d <= end; k++, d = addDays(max(d, i.today), QUIZ_EVERY_DAYS))
      push({ date: d, kind: "QUIZ", title: `${s.label} quiz`, detail: "MCQ + short answer; wrong answers come back for review", start: { type: "quiz", subject: s.subject } });
  }

  if (i.dueQuizItems > 0)
    push({ date: i.today, kind: "REVIEW", title: "Quiz review", detail: `${i.dueQuizItems} question${i.dueQuizItems === 1 ? "" : "s"} you got wrong, due again`, start: { type: "quiz", subject: "REVIEW" } });

  // OA simulations in the last 6 weeks: Amazon on Saturdays, fintech on Sundays, weekly.
  const windowStart = addDays(i.seasonStart, -OA_WINDOW_DAYS);
  for (const [kind, day, title] of [
    ["AMAZON", 6, "Amazon-style OA simulation"],
    ["FINTECH", 0, "Bank/fintech OA simulation"],
  ] as const) {
    const last = i.lastOa[kind];
    let d = onOrAfterDow(max(max(windowStart, i.today), last ? addDays(last, 7) : windowStart), day);
    for (let k = 0; k < 4 && d <= end; k++, d = addDays(d, 7))
      push({ date: d, kind: "OA", title, detail: kind === "AMAZON" ? "2 problems ~70 min + work style + work simulation" : "2 problems + CS MCQs + aptitude", start: { type: "oa", oa: kind } });
  }

  const order: Record<TestKind, number> = { COMPANY: -1, OA: 0, MOCK: 0.5, STEP: 1, MIXED: 2, QUIZ: 3, REVIEW: 4 };
  return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
}

export const sortEvents = (evs: CalendarEvent[]) => {
  const order: Record<TestKind, number> = { COMPANY: -1, OA: 0, MOCK: 0.5, STEP: 1, MIXED: 2, QUIZ: 3, REVIEW: 4 };
  return [...evs].sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
};
