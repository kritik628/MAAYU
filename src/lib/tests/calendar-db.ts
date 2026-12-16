import type { PrismaClient } from "@prisma/client";
import { activeRoadmap, istYmd } from "@/lib/planner/service";
import { testCalendar, addDays, sortEvents, type CalendarEvent } from "./calendar";
import { loadMockSchedule } from "@/lib/mocks/schedule-db";
import { MOCK_KINDS } from "@/lib/mocks/core";
import { QUIZ_SUBJECTS } from "./cs";

const istMidnightOf = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`);

export async function loadCalendar(db: PrismaClient, now = new Date()) {
  const today = istYmd(now);
  const [profile, roadmap, steps, stepTests, lastMixed, csDone, milestones, quizzes, due, oas, solved] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 }, select: { placementSeasonStart: true } }),
    activeRoadmap(db),
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, select: { id: true, title: true } }),
    db.stepTest.findMany({ where: { finishedAt: { not: null }, kind: "STEP" }, select: { stepId: true, finishedAt: true } }),
    db.stepTest.findFirst({ where: { kind: "MIXED", finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } }),
    db.planItem.findMany({ where: { kind: "CS", status: "DONE", topic: { startsWith: "CS:" } }, select: { topic: true } }),
    db.milestone.count({ where: { status: { not: "NOT_STARTED" } } }),
    db.quizAttempt.findMany({ where: { finishedAt: { not: null } }, select: { subject: true, finishedAt: true }, orderBy: { finishedAt: "desc" } }),
    db.quizItem.count({ where: { nextReviewAt: { lte: now } } }),
    db.oaSim.findMany({ where: { finishedAt: { not: null } }, select: { kind: true, finishedAt: true }, orderBy: { finishedAt: "desc" } }),
    db.problemProgress.count({ where: { status: "SOLVED" } }),
  ]);
  const seasonStart = istYmd(profile?.placementSeasonStart ?? new Date(now.getTime() + 120 * 86400e3));
  const roadmapStart = roadmap ? istYmd(roadmap.startDate) : null;
  const started = new Set(csDone.map((c) => c.topic!.split(":")[1]));
  if (milestones > 0) started.add("BARBERBOOK");
  // Subjects quizzed before also count as started.
  for (const q of quizzes) if (QUIZ_SUBJECTS[q.subject]) started.add(q.subject);
  const lastQuiz = (s: string) => {
    const q = quizzes.find((x) => x.subject === s);
    return q ? istYmd(q.finishedAt!) : null;
  };
  const lastOa = (k: string) => {
    const o = oas.find((x) => x.kind === k);
    return o ? istYmd(o.finishedAt!) : null;
  };
  const events = testCalendar({
    today,
    seasonStart,
    roadmapStart,
    stepTests: (roadmap?.items ?? [])
      .filter((r) => r.track === "TEST")
      .map((r) => {
        const step = steps.find((s) => s.title === r.topic) ?? null;
        const weekStart = roadmapStart ? addDays(roadmapStart, r.weekIndex * 7) : today;
        return {
          weekIndex: r.weekIndex,
          stepId: step?.id ?? null,
          topic: r.topic,
          target: r.target,
          doneSinceWeekStart: !!step && stepTests.some((t) => t.stepId === step.id && istYmd(t.finishedAt!) >= weekStart),
        };
      }),
    lastMixed: lastMixed ? istYmd(lastMixed.finishedAt!) : null,
    hasSolved: solved > 0,
    quizSubjects: Object.entries(QUIZ_SUBJECTS)
      .filter(([k]) => started.has(k))
      .map(([subject, label]) => ({ subject, label, lastQuiz: lastQuiz(subject) })),
    dueQuizItems: due,
    lastOa: { AMAZON: lastOa("AMAZON"), FINTECH: lastOa("FINTECH") },
  });
  // Mocks and company OA/interview dates share the calendar.
  const horizon = addDays(today, 28);
  const [mocks, companies] = await Promise.all([
    loadMockSchedule(db, now),
    db.targetCompany.findMany({ where: { OR: [{ oaAt: { gte: istMidnightOf(today) } }, { interviewAt: { gte: istMidnightOf(today) } }] } }),
  ]);
  const extra: CalendarEvent[] = [];
  for (const m of mocks.slots)
    extra.push({
      date: m.date,
      kind: "MOCK",
      title: `Mock: ${MOCK_KINDS[m.kind].label}${m.company ? ` (for ${m.company})` : ""}`,
      detail: m.human ? "with a real person this time: a senior, friend or peer platform; log it on /mocks" : MOCK_KINDS[m.kind].blurb,
      start: m.human ? { type: "link", href: "/mocks", label: "Log it" } : { type: "mock", kind: m.kind, companyId: m.companyId },
      overdue: m.overdue,
    });
  for (const c of companies)
    for (const [at, what] of [
      [c.oaAt, "OA"],
      [c.interviewAt, "interview"],
    ] as const) {
      if (!at) continue;
      const d = istYmd(at);
      if (d < today || d > horizon) continue;
      extra.push({ date: d, kind: "COMPANY", title: `${c.name} ${what}`, detail: `at ${new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(at)} · day-before checklist ready`, start: { type: "link", href: `/placement/${c.id}`, label: "Checklist" }, overdue: false });
    }
  return { today, seasonStart, events: sortEvents([...events, ...extra]), oaWindowOpen: addDays(seasonStart, -42) <= today, oaWindowStart: addDays(seasonStart, -42) };
}
