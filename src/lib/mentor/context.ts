/** The data snapshot Senior sees: compact, factual, no invented fields. */
import type { PrismaClient } from "@prisma/client";
import { getProgress } from "@/lib/progress/queries";
import { activeRoadmap, istMidnight, istYmd, addDaysYmd } from "@/lib/planner/service";
import { measureSpeed } from "@/lib/planner/speed-db";
import type { RoadmapSummary } from "@/lib/planner/roadmap";
import { csScores } from "@/lib/tests/cs";
import { mockStats } from "@/lib/mocks/service";

const arr = (s: string | null | undefined) => {
  try {
    const v = JSON.parse(s ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export async function mentorContext(db: PrismaClient, now = new Date()) {
  const today = istYmd(now);
  const weekAgo = istMidnight(addDaysYmd(today, -7));
  const [p, profile, roadmap, speed, notes, checkins, plans, milestones, upcoming, recent, cs, oas, tests] = await Promise.all([
    getProgress(),
    db.profile.findUnique({ where: { id: 1 } }),
    activeRoadmap(db),
    measureSpeed(db),
    db.note.findMany({ select: { title: true, topic: true, lastReviewedAt: true }, orderBy: { updatedAt: "desc" }, take: 60 }),
    db.checkIn.findMany({ where: { date: { gte: weekAgo } }, orderBy: { date: "asc" } }),
    db.dailyPlan.findMany({ where: { date: { gte: weekAgo } }, include: { items: { select: { status: true, minutes: true, kind: true } } }, orderBy: { date: "asc" } }),
    db.milestone.findMany({ orderBy: { sortOrder: "asc" }, include: { tasks: { select: { done: true } } } }),
    db.contest.findMany({ where: { startTime: { gte: now } }, orderBy: { startTime: "asc" }, take: 4 }),
    db.contest.findMany({ where: { participated: true }, orderBy: { startTime: "desc" }, take: 3 }),
    csScores(db),
    db.oaSim.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, take: 3 }),
    db.stepTest.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, take: 5, include: { step: { select: { title: true } } } }),
  ]);
  const [mocks, companies, followUps, resume] = await Promise.all([
    mockStats(db),
    db.targetCompany.findMany({ orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { name: true, status: true, cgpaCutoff: true, oaAt: true, interviewAt: true } }),
    db.followUp.count({ where: { status: "OPEN" } }),
    db.resumeVersion.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true, checkJson: true } }),
  ]);
  const summary = roadmap?.summaryJson ? (JSON.parse(roadmap.summaryJson) as RoadmapSummary) : null;
  const weekIdx = roadmap ? Math.floor((now.getTime() - roadmap.startDate.getTime()) / (7 * 86400e3)) : null;

  return {
    asOf: today,
    profile: profile && {
      name: profile.name,
      college: profile.college,
      goal: profile.primaryGoal,
      dsaLevel: profile.dsaLevel,
      language: profile.language,
      hoursPerDay: profile.dailyHoursDefault,
      daysToPlacementSeason: p.daysLeft,
      selfReportedStrengths: arr(profile.strengths),
      selfReportedWeakTopics: arr(profile.weakTopics),
      biggestProblem: profile.biggestProblem,
    },
    progress: {
      streakDays: p.streak,
      activeDaysLast30: p.activeLast30,
      problemsLast7Days: p.last7,
      leetcodeSolvedTotal: p.lcSolved,
      a2z: p.sheet,
      weakTopics: p.weakTopics.slice(0, 6).map((w) => ({ topic: w.topic, evidence: w.evidence })),
      readiness: p.readiness.map((r) => ({ tier: r.tier, score: r.score, draggingDown: r.dragging.map((d) => `${d.label}: ${d.note}`) })),
      ratings: { LEETCODE: p.ratings.LEETCODE.slice(-6), CODEFORCES: p.ratings.CODEFORCES.slice(-6) },
    },
    learningSpeed: speed
      .filter((s) => s.evidence >= 3)
      .map((s) => ({ step: s.step, verdict: s.strength ?? "not enough data", timeVsExpected: s.timeRatio && +s.timeRatio.toFixed(2), problemsPerHour: s.perHour && +s.perHour.toFixed(1), notes: s.notes })),
    roadmap: summary && {
      fits: summary.feasible,
      message: summary.message,
      hoursPerDayNeeded: summary.requiredHoursPerDay,
      cuts: summary.cuts,
      paceNote: summary.paceNote,
      thisWeek: roadmap!.items.filter((i) => i.weekIndex === weekIdx).map((i) => `${i.track}: ${i.topic}: ${i.target}`),
    },
    last7Days: plans.map((pl) => {
      const ci = checkins.find((c) => c.id === pl.checkInId);
      const total = pl.items.reduce((a, i) => a + i.minutes, 0);
      const done = pl.items.filter((i) => i.status === "DONE").reduce((a, i) => a + i.minutes, 0);
      return { date: istYmd(pl.date), mode: pl.mode, hoursGiven: ci?.hoursAvailable, energy: ci?.energy, blockers: ci?.blockers, planDonePct: total ? Math.round((done / total) * 100) : 0 };
    }),
    daysWithoutCheckIn: 7 - checkins.length,
    notebook: { notes: notes.length, topics: [...new Set(notes.map((n) => n.topic))], titles: notes.slice(0, 30).map((n) => n.title) },
    barberbook: milestones.map((m) => ({ milestone: m.title, status: m.status, tasksDone: `${m.tasks.filter((t) => t.done).length}/${m.tasks.length}` })),
    contests: {
      upcoming: upcoming.map((c) => ({ name: c.name, start: c.startTime.toISOString(), registered: c.registered })),
      recent: recent.map((c) => ({ name: c.name, solved: c.solved, of: c.totalProblems, rank: c.rank, ratingChange: c.ratingAfter != null && c.ratingBefore != null ? c.ratingAfter - c.ratingBefore : null })),
    },
    mocks: { averageLast4: mocks.recent == null ? "none yet" : Math.round(mocks.recent * 100) + "%", byDimensionOutOf5: mocks.dims, total: mocks.total, withRealPeople: mocks.humans, openFollowUps: followUps },
    companies: companies
      .filter((c) => c.status !== "NOT_APPLIED" || c.oaAt || c.interviewAt)
      .map((c) => ({ name: c.name, status: c.status, cgpaCutoff: c.cgpaCutoff, oa: c.oaAt && istYmd(c.oaAt), interview: c.interviewAt && istYmd(c.interviewAt) })),
    resume: resume ? { lastChecked: istYmd(resume.createdAt), unverifiedClaims: (JSON.parse(resume.checkJson).claims as { onResume: boolean; status: string }[]).filter((c) => c.onResume && c.status !== "VERIFIED").length } : "not uploaded yet",
    tests: {
      csAccuracy: Object.fromEntries(Object.entries(cs).map(([k, v]) => [k, v == null ? "not measured" : Math.round(v * 100) + "%"])),
      recentStepTests: tests.map((t) => ({ step: t.step?.title ?? "mixed", score: t.score })),
      recentOaSims: oas.map((o) => ({ kind: o.kind, score: o.score, date: istYmd(o.finishedAt!) })),
    },
  };
}
export type MentorContext = Awaited<ReturnType<typeof mentorContext>>;
