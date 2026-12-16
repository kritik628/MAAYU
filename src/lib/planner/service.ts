/**
 * Planner service: reads the DB, feeds the pure planners (roadmap.ts, daily.ts),
 * and persists the results. All decisions are deterministic; AI only writes notes.
 */
import type { PrismaClient } from "@prisma/client";
import { parseJsonArray } from "@/lib/db";
import { CS_SYLLABUS, DIAGNOSTIC_PATTERNS, MILESTONE_TASKS } from "../../../data/phase3-data";
import { buildRoadmap, diffRoadmaps, type Level, type RoadmapSummary, type StepLeft, type Strength } from "./roadmap";
import { buildDailyPlan, type Candidate, type DailyInput, type Energy, type NewProblem } from "./daily";
import { measureSpeed } from "./speed-db";
import { csScores } from "@/lib/tests/cs";
import type { TopicSpeed } from "./speed";

// ───────── dates (IST) ─────────
export const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const istMidnight = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`);
export const addDaysYmd = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export function mondayOf(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return addDaysYmd(ymd, -((d.getUTCDay() + 6) % 7));
}
const fmtTime = (d: Date) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

/** SKIM steps: only problems with a verified LeetCode Medium/Hard get scheduled. */
export const skimmable = (p: { lcDifficulty: string | null }) => p.lcDifficulty === "Medium" || p.lcDifficulty === "Hard";

export const levelOf = (p: { lcDifficulty: string | null; difficulty: string | null }): Level =>
  (p.lcDifficulty as Level) ?? (p.difficulty === "basic" ? "Easy" : p.difficulty === "pro" ? "Hard" : "Medium");

// ───────── seed helpers ─────────
export async function ensureMilestoneTasks(db: PrismaClient) {
  const milestones = await db.milestone.findMany();
  for (const m of milestones) {
    const tasks = MILESTONE_TASKS[m.key];
    if (!tasks) continue;
    for (const [i, t] of tasks.entries()) {
      await db.milestoneTask.upsert({
        where: { milestoneId_key: { milestoneId: m.id, key: t.key } },
        create: { milestoneId: m.id, key: t.key, order: i, title: t.title, estMinutes: t.estMinutes, done: m.status === "DONE" || m.status === "VERIFIED" },
        update: { order: i, title: t.title, estMinutes: t.estMinutes },
      });
    }
  }
}

// ───────── strengths per A2Z step ─────────
const TOPIC_TO_STEP: [RegExp, RegExp][] = [
  [/array/i, /^arrays$/i],
  [/hash/i, /^hashing$/i],
  [/^trees?$|binary tree/i, /^binary trees$/i],
  [/two pointer|sliding/i, /sliding window/i],
  [/dynamic|^dp$/i, /dynamic programming/i],
  [/graph/i, /^graphs$/i],
  [/backtrack|recursion/i, /^recursion$/i],
  [/greedy/i, /greedy/i],
  [/trie/i, /^tries$/i],
  [/heap|priority/i, /^heaps$/i],
  [/stack|queue/i, /stack/i],
  [/^binary search$/i, /^binary search$/i],
  [/linked/i, /linked/i],
  [/bit/i, /bit manipulation/i],
  [/bst|binary search tree/i, /binary search trees/i],
];

export interface Baseline {
  patterns: Record<string, Strength>;
  cs: Record<string, number>; // subject → 0..1
}

export async function getBaseline(db: PrismaClient): Promise<{ baseline: Baseline; finishedAt: Date } | null> {
  const d = await db.diagnostic.findFirst({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } });
  return d?.baselineJson ? { baseline: JSON.parse(d.baselineJson), finishedAt: d.finishedAt! } : null;
}

/**
 * Strength per step title. Later sources win:
 * what the profile says → the diagnostic → measured learning speed (once there's enough evidence).
 */
export async function stepStrengths(db: PrismaClient, speed?: TopicSpeed[]): Promise<Map<string, Strength>> {
  const [steps, profile, base, measured] = await Promise.all([
    db.sheetStep.findMany({ where: { sheet: "A2Z" } }),
    db.profile.findUnique({ where: { id: 1 } }),
    getBaseline(db),
    speed ? Promise.resolve(speed) : measureSpeed(db),
  ]);
  const out = new Map<string, Strength>(steps.map((s) => [s.title, "OK" as Strength]));
  const mark = (topic: string, st: Strength) => {
    for (const [re, stepRe] of TOPIC_TO_STEP) if (re.test(topic)) for (const s of steps) if (stepRe.test(s.title)) out.set(s.title, st);
  };
  for (const t of parseJsonArray(profile?.strengths ?? "[]")) mark(t, "STRONG");
  for (const t of parseJsonArray(profile?.weakTopics ?? "[]")) mark(t, "WEAK");
  if (base) {
    for (const p of DIAGNOSTIC_PATTERNS) {
      const st = base.baseline.patterns[p.pattern];
      if (!st) continue;
      const step = steps.filter((s) => p.stepMatch.test(s.title)).sort((a, b) => a.order - b.order)[0];
      if (step) out.set(step.title, st);
    }
  }
  for (const m of measured) if (m.strength && out.has(m.step)) out.set(m.step, m.strength);
  return out;
}

// ───────── roadmap ─────────
export async function csRemaining(db: PrismaClient) {
  const done = new Set(
    (await db.planItem.findMany({ where: { kind: "CS", status: "DONE", topic: { startsWith: "CS:" } }, select: { topic: true } })).map((x) => x.topic!),
  );
  return CS_SYLLABUS.filter((s) => !done.has(`CS:${s.subject}:${s.key}`));
}

export async function generateRoadmap(db: PrismaClient, reason: string, now = new Date()) {
  await ensureMilestoneTasks(db);
  const speed = await measureSpeed(db);
  const [profile, steps, problems, strengths, base, csLeft, milestones, prev, recentSolved] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { id: 1 } }),
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } }),
    db.problem.findMany({ where: { source: "A2Z", kind: "PRACTICE" }, select: { stepId: true, lcDifficulty: true, difficulty: true, progress: { select: { status: true, revisionCount: true } } } }),
    stepStrengths(db, speed),
    getBaseline(db),
    csRemaining(db),
    db.milestone.findMany({ orderBy: { sortOrder: "asc" }, include: { tasks: true } }),
    db.roadmap.findFirst({ where: { active: true }, orderBy: { version: "desc" }, include: { items: true } }),
    db.problemProgress.count({ where: { solvedAt: { gte: new Date(now.getTime() - 28 * 86400e3) }, problem: { source: "A2Z" } } }),
  ]);

  const stepsLeft: StepLeft[] = steps.map((s) => {
    const skim = s.planMode === "SKIM";
    const left = problems.filter((p) => p.stepId === s.id && (!p.progress || p.progress.status === "NOT_STARTED") && (!skim || skimmable(p)));
    const count = (l: Level) => left.filter((p) => levelOf(p) === l).length;
    return { order: s.order, title: s.title, easy: count("Easy"), medium: count("Medium"), hard: count("Hard"), strength: strengths.get(s.title) ?? "OK", timeFactor: speed.find((x) => x.step === s.title)?.timeFactor ?? null };
  });
  const unrevised = problems.filter((p) => p.progress && p.progress.status === "SOLVED" && p.progress.revisionCount === 0).length;
  const csBySubject = new Map<string, number>();
  for (const s of csLeft) csBySubject.set(s.subject, (csBySubject.get(s.subject) ?? 0) + s.minutes);
  const csMeasured = await csScores(db); // quiz accuracy, blended with the diagnostic
  const csStrength = (subject: string): Strength => {
    const v = csMeasured[subject] ?? base?.baseline.cs[subject];
    return v == null ? "OK" : v >= 0.67 ? "STRONG" : v <= 0.34 ? "WEAK" : "OK";
  };
  const project = milestones
    .filter((m) => m.status !== "DONE" && m.status !== "VERIFIED")
    .map((m) => ({ key: m.key, title: m.title, remainingMin: m.tasks.filter((t) => !t.done).reduce((a, t) => a + t.estMinutes, 0) }))
    .filter((m) => m.remainingMin > 0);

  const today = istYmd(now);
  const start = istMidnight(mondayOf(today));
  const { items, summary } = buildRoadmap({
    start,
    seasonStart: profile.placementSeasonStart,
    hoursPerDay: profile.dailyHoursDefault,
    steps: stepsLeft,
    unrevised,
    cs: [...csBySubject].map(([subject, remainingMin]) => ({ subject, remainingMin, strength: csStrength(subject) })),
    project,
    measuredPerWeek: recentSolved >= 4 ? recentSolved / 4 : null,
  });

  const prevSummary = prev?.summaryJson ? (JSON.parse(prev.summaryJson) as RoadmapSummary) : null;
  const diff = prev ? diffRoadmaps(prev.items, items, prevSummary?.cuts ?? [], summary.cuts) : null;
  const version = (prev?.version ?? (await db.roadmap.aggregate({ _max: { version: true } }))._max.version ?? 0) + 1;
  const maxVersion = (await db.roadmap.aggregate({ _max: { version: true } }))._max.version ?? 0;

  const created = await db.$transaction(async (tx) => {
    await tx.roadmap.updateMany({ where: { active: true }, data: { active: false } });
    return tx.roadmap.create({
      data: {
        version: Math.max(version, maxVersion + 1),
        active: true,
        reason,
        startDate: start,
        diffJson: diff ? JSON.stringify(diff) : null,
        summaryJson: JSON.stringify(summary),
        items: {
          create: items.map((i) => ({ weekIndex: i.weekIndex, weekStart: i.weekStart, track: i.track, topic: i.topic, target: i.target, targetCount: i.targetCount, notes: i.notes ?? null })),
        },
      },
    });
  });
  return { roadmap: created, summary, diff };
}

export async function activeRoadmap(db: PrismaClient) {
  return db.roadmap.findFirst({ where: { active: true }, orderBy: { version: "desc" }, include: { items: { orderBy: [{ weekIndex: "asc" }, { id: "asc" }] } } });
}

// ───────── check-in prefill ─────────
export async function yesterdaySummary(db: PrismaClient, today: string) {
  const y = addDaysYmd(today, -1);
  const from = istMidnight(y);
  const to = istMidnight(today);
  const [subs, plan] = await Promise.all([
    db.submission.findMany({ where: { submittedAt: { gte: from, lt: to } }, orderBy: { submittedAt: "asc" } }),
    db.dailyPlan.findUnique({ where: { date: from }, include: { items: true } }),
  ]);
  const ac = [...new Map(subs.filter((s) => s.verdict === "AC").map((s) => [`${s.platform}:${s.problemSlug}`, s])).values()];
  const lines: string[] = [];
  if (ac.length) lines.push(`Solved: ${ac.map((s) => s.title).join(", ")} (${ac.length} accepted, ${subs.length} submissions).`);
  else if (subs.length) lines.push(`${subs.length} submissions, none accepted.`);
  if (plan) {
    const done = plan.items.filter((i) => i.status === "DONE");
    const missed = plan.items.filter((i) => i.status !== "DONE" && i.status !== "SKIPPED");
    lines.push(`Plan: ${done.length}/${plan.items.length} done${missed.length ? `; not done: ${missed.map((i) => i.title).slice(0, 4).join(", ")}` : ""}.`);
  }
  return {
    text: lines.join(" ") || "",
    activity: ac.map((s) => ({ platform: s.platform, title: s.title, slug: s.problemSlug })),
    nothingTracked: !subs.length && !plan,
  };
}

// ───────── daily plan ─────────
export interface CheckInInput {
  didYesterday: string | null;
  hours: number;
  energy: Energy;
  blockers: string | null;
  skipContest: boolean;
}

async function gatherDailyInput(db: PrismaClient, today: string, ci: CheckInInput, exclude: Set<string>, now: Date) {
  const dayStart = istMidnight(today);
  const dayEnd = istMidnight(addDaysYmd(today, 1));
  const prevPlan = await db.dailyPlan.findFirst({ where: { date: { lt: dayStart } }, orderBy: { date: "desc" }, include: { items: true } });
  const carryRows = (prevPlan?.items ?? []).filter((i) => i.status === "TODO" || i.status === "CARRIED").filter((i) => i.kind !== "CONTEST");

  const [strengths, steps, unsolved, due, sprintRows, upsolves, contests, roadmap, csLeft, tasks, resources] = await Promise.all([
    stepStrengths(db),
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } }),
    db.problem.findMany({
      where: { source: "A2Z", kind: "PRACTICE", OR: [{ progress: null }, { progress: { status: "NOT_STARTED" } }] },
      orderBy: { order: "asc" },
      include: { step: { select: { title: true, planMode: true, order: true } } },
    }),
    db.problemProgress.findMany({
      where: { nextReviewAt: { lt: dayEnd } },
      orderBy: { nextReviewAt: "asc" },
      include: { problem: { select: { id: true, title: true, step: { select: { title: true } } } } },
    }),
    db.problemProgress.findMany({
      where: { status: "SOLVED", revisionCount: 0, nextReviewAt: null, problem: { source: "A2Z", kind: "PRACTICE" } },
      include: { problem: { select: { id: true, title: true, order: true, step: { select: { title: true, order: true } } } } },
    }),
    db.upsolve.findMany({ where: { status: "TODO", scheduledFor: { lt: dayEnd } }, orderBy: { scheduledFor: "asc" } }),
    db.contest.findMany({ where: { startTime: { gte: dayStart, lt: dayEnd } }, orderBy: { startTime: "asc" } }),
    activeRoadmap(db),
    csRemaining(db),
    db.milestoneTask.findMany({
      where: { done: false, milestone: { status: { notIn: ["DONE", "VERIFIED"] } } },
      include: { milestone: true },
      orderBy: [{ milestone: { sortOrder: "asc" } }, { order: "asc" }],
    }),
    db.resource.findMany({ where: { approved: true, linkStatus: { not: "DEAD" } }, orderBy: { id: "asc" } }),
  ]);
  const resourceFor = (topic: string) => resources.find((r) => r.topic === topic && r.linkStatus === "OK") ?? resources.find((r) => r.topic === topic);

  // Sprint: on while any solved problem is unrevised and the roadmap still has sprint weeks
  const weekIdx = roadmap ? Math.floor((dayStart.getTime() - roadmap.startDate.getTime()) / (7 * 86400e3)) : 0;
  const summary = roadmap?.summaryJson ? (JSON.parse(roadmap.summaryJson) as RoadmapSummary) : null;
  const sprint = sprintRows.length > 0 && (summary ? weekIdx < Math.max(1, summary.sprintWeeks) : true);

  // New problems: sheet order, skip SKIM steps' Easy problems, cap the window to the first 2 open steps
  const openSteps: number[] = [];
  const newProblems: NewProblem[] = [];
  for (const p of unsolved) {
    const level = levelOf(p);
    if (p.step?.planMode === "SKIM" && !skimmable(p)) continue;
    const so = p.step?.order ?? 0;
    if (!openSteps.includes(so)) {
      if (openSteps.length >= 2) break;
      openSteps.push(so);
    }
    newProblems.push({
      problemId: p.id,
      title: p.title,
      url: p.leetcodeUrl ?? p.tufUrl ?? p.otherUrl,
      level,
      step: p.step?.title ?? "",
      weak: strengths.get(p.step?.title ?? "") === "WEAK",
    });
  }

  // CS: next session in a subject scheduled this week, else the next one overall
  const weekCs = new Set(roadmap?.items.filter((i) => i.weekIndex === weekIdx && i.track === "CS").map((i) => i.topic) ?? []);
  const cs = csLeft.find((s) => weekCs.has(s.subject)) ?? csLeft[0] ?? null;
  const res = cs ? resourceFor(cs.resourceTopic) : undefined;
  const csCandidate: Candidate | null = cs
    ? { kind: "CS", title: `${cs.subject}: ${cs.title}`, url: res?.url ?? null, resourceId: res?.id, minutes: cs.minutes, topic: `CS:${cs.subject}:${cs.key}`, detail: res ? `Read: ${res.title}` : undefined }
    : null;

  const task = tasks[0];
  const projectRes = resources.find((r) => r.topic === "PROJECT" && task && new RegExp(task.milestone.key.split("-")[0], "i").test(r.title));
  const projectCandidate: Candidate | null = task
    ? {
        kind: "PROJECT",
        title: `BarberBook: ${task.title}`,
        url: projectRes?.url ?? "/barberbook",
        minutes: task.estMinutes,
        taskId: task.id,
        milestoneId: task.milestoneId,
        topic: `PROJECT:${task.milestone.key}`,
        detail: task.milestone.title,
      }
    : null;

  const carry: Candidate[] = carryRows.map((i) => ({
    kind: i.kind as Candidate["kind"],
    title: i.title,
    url: i.url,
    minutes: i.minutes,
    detail: i.detail ?? undefined,
    problemId: i.problemId ?? undefined,
    upsolveId: i.upsolveId ?? undefined,
    taskId: i.taskId ?? undefined,
    milestoneId: i.milestoneId ?? undefined,
    resourceId: i.resourceId ?? undefined,
    topic: i.topic ?? undefined,
    carriedFromId: i.id,
    carryCount: i.carryCount + 1,
  }));
  // Drop carried items whose underlying work is already done (solved via sync, task finished, upsolve done)
  const solvedIds = new Set(
    (await db.problemProgress.findMany({ where: { problemId: { in: carry.filter((c) => c.kind === "DSA_NEW").map((c) => c.problemId!) }, status: { not: "NOT_STARTED" } } })).map((p) => p.problemId),
  );
  const openFollowUps = await db.followUp.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" } });
  const openFu = new Set(openFollowUps.map((f) => `followup:${f.id}`));
  const openUpsolves = new Set(upsolves.map((u) => u.id));
  const openTasks = new Set(tasks.map((t) => t.id));
  const carryLive = carry.filter(
    (c) => !(c.kind === "DSA_NEW" && solvedIds.has(c.problemId!)) && !(c.kind === "UPSOLVE" && !openUpsolves.has(c.upsolveId!)) && !(c.kind === "PROJECT" && !openTasks.has(c.taskId!)) && !(c.kind === "PREP" && !openFu.has(c.topic ?? "")),
  );

  const notEx = <T extends { problemId?: number; upsolveId?: number; taskId?: number }>(x: T) =>
    !(x.problemId && exclude.has(`p${x.problemId}`)) && !(x.upsolveId && exclude.has(`u${x.upsolveId}`)) && !(x.taskId && exclude.has(`t${x.taskId}`));

  const input: DailyInput = {
    hours: ci.hours,
    energy: ci.energy,
    skipContest: ci.skipContest,
    sprint,
    contests: contests
      .filter((c) => c.startTime > now || c.startTime.getTime() + c.durationSec * 1000 > now.getTime())
      .filter((c) => !exclude.has(`c${c.id}`))
      .map((c) => ({ contestId: c.id, name: c.name, url: c.registerUrl ?? c.url, minutes: Math.round(c.durationSec / 60), startLabel: `starts ${fmtTime(c.startTime)}` })),
    carry: carryLive.filter(notEx),
    dueRevisions: due.filter((d) => !exclude.has(`p${d.problemId}`)).map((d) => ({ problemId: d.problem.id, title: d.problem.title, step: d.problem.step?.title ?? "" })),
    sprintQueue: sprintRows
      .sort((a, b) => (a.problem.step?.order ?? 0) - (b.problem.step?.order ?? 0) || a.problem.order - b.problem.order)
      .filter((d) => !exclude.has(`p${d.problemId}`))
      .map((d) => ({ problemId: d.problem.id, title: d.problem.title, step: d.problem.step?.title ?? "" })),
    upsolves: upsolves
      .filter((u) => !exclude.has(`u${u.id}`))
      .map((u) => ({ upsolveId: u.id, title: u.title, url: u.url, editorialUrl: u.editorialUrl, topics: parseJsonArray(u.topics) })),
    newProblems: newProblems.filter((p) => !exclude.has(`p${p.problemId}`)),
    cs: csCandidate && !exclude.has(`${csCandidate.topic}`) ? csCandidate : null,
    project: projectCandidate && notEx(projectCandidate) ? projectCandidate : null,
    prep: openFollowUps
      .filter((f) => !exclude.has(`PREP:followup:${f.id}`))
      .map((f) => ({ kind: "PREP" as const, title: `Mock follow-up: ${f.title}`, url: f.mockId ? `/mocks/${f.mockId}` : "/mocks", minutes: f.minutes, detail: f.detail ?? undefined, topic: `followup:${f.id}` })),
  };
  return { input, prevPlan, carryRows, contests, steps };
}

/** Planned vs done over the last 7 plans (before today). */
export async function recentCompletion(db: PrismaClient, today: string) {
  const plans = await db.dailyPlan.findMany({
    where: { date: { lt: istMidnight(today), gte: istMidnight(addDaysYmd(today, -7)) } },
    include: { items: true },
  });
  let planned = 0;
  let done = 0;
  for (const p of plans)
    for (const i of p.items) {
      if (i.status === "SKIPPED" || i.status === "CARRIED") continue; // carried work is counted where it lands
      planned += i.minutes;
      if (i.status === "DONE") done += i.minutes;
    }
  return { plans: plans.length, planned, done, rate: planned ? done / planned : null };
}

/** Create (or rebuild) today's plan from a check-in. Keeps anything already ticked today. */
export async function planToday(db: PrismaClient, ci: CheckInInput, now = new Date()) {
  const today = istYmd(now);
  const date = istMidnight(today);
  await ensureMilestoneTasks(db);

  // Roadmap: create on first use; re-plan on Sunday (weekly) or when clearly behind.
  let replan: { reason: string } | null = null;
  const roadmap = await activeRoadmap(db);
  const completion = await recentCompletion(db, today);
  if (!roadmap) replan = { reason: "initial (no diagnostic yet: defaults from your profile)" };
  else {
    const ageDays = (now.getTime() - roadmap.createdAt.getTime()) / 86400e3;
    const isSunday = new Date(`${today}T00:00:00Z`).getUTCDay() === 0;
    if (isSunday && ageDays >= 5) replan = { reason: "weekly re-plan (Sunday)" };
    else if (completion.plans >= 3 && completion.rate !== null && completion.rate < 0.6 && ageDays >= 3)
      replan = { reason: `behind: only ${Math.round(completion.rate * 100)}% of the last week's planned time was done` };
  }
  const replanned = replan ? await generateRoadmap(db, replan.reason, now) : null;

  const checkIn = await db.checkIn.upsert({
    where: { date },
    create: { date, didYesterday: ci.didYesterday, hoursAvailable: ci.hours, energy: ci.energy, blockers: ci.blockers },
    update: { didYesterday: ci.didYesterday, hoursAvailable: ci.hours, energy: ci.energy, blockers: ci.blockers },
  });

  // Rebuilding today: keep DONE items, plan the remaining time around them.
  const existing = await db.dailyPlan.findUnique({ where: { date }, include: { items: true } });
  const keep = existing?.items.filter((i) => i.status === "DONE" || i.status === "SKIPPED") ?? [];
  const exclude = new Set<string>();
  for (const i of keep) {
    if (i.problemId) exclude.add(`p${i.problemId}`);
    if (i.upsolveId) exclude.add(`u${i.upsolveId}`);
    if (i.taskId) exclude.add(`t${i.taskId}`);
    if (i.contestId) exclude.add(`c${i.contestId}`);
    if (i.kind === "CS" && i.topic) exclude.add(i.topic);
    if (i.kind === "PREP" && i.topic) exclude.add(`PREP:${i.topic}`);
  }
  const doneMin = keep.filter((i) => i.status === "DONE").reduce((a, i) => a + i.minutes, 0);
  const { input, prevPlan, carryRows } = await gatherDailyInput(db, today, { ...ci, hours: Math.max(0, ci.hours - doneMin / 60) }, exclude, now);
  // Bad-day thresholds use what you said, not what's left after ticking
  const out = buildDailyPlan(ci.hours < 1 || ci.energy === "LOW" ? { ...input, hours: ci.hours } : input);

  if (completion.rate !== null && completion.plans >= 3 && completion.rate < 0.6)
    out.notes.unshift(
      `Straight talk: last 7 days you finished ${Math.round(completion.rate * 100)}% of planned time (${Math.round(completion.done / 60)} of ${Math.round(completion.planned / 60)} h). ${
        replanned ? "The roadmap was re-planned; see what moved on the Roadmap page." : "Plan fewer hours and finish them; finishing beats planning."
      }`,
    );
  if (ci.blockers) out.notes.push(`Blocker noted: "${ci.blockers}". Plan sized to the ${ci.hours} h you gave.`);

  const plan = await db.$transaction(async (tx) => {
    const p = existing
      ? await tx.dailyPlan.update({ where: { id: existing.id }, data: { checkInId: checkIn.id, mode: out.mode, summary: JSON.stringify({ budget: out.budget, total: out.total, notes: out.notes }), explanation: null } })
      : await tx.dailyPlan.create({ data: { date, checkInId: checkIn.id, mode: out.mode, summary: JSON.stringify({ budget: out.budget, total: out.total, notes: out.notes }) } });
    if (existing) await tx.planItem.deleteMany({ where: { planId: p.id, status: { in: ["TODO"] } } });
    const base = keep.length;
    for (const [i, it] of out.items.entries()) {
      await tx.planItem.create({
        data: {
          planId: p.id,
          order: base + i,
          kind: it.kind,
          title: it.title,
          url: it.url,
          minutes: it.minutes,
          detail: it.detail ?? null,
          section: it.section,
          problemId: it.problemId ?? null,
          upsolveId: it.upsolveId ?? null,
          contestId: it.contestId ?? null,
          taskId: it.taskId ?? null,
          milestoneId: it.milestoneId ?? null,
          resourceId: it.resourceId ?? null,
          topic: it.topic ?? null,
          carriedFromId: it.carriedFromId ?? null,
          carryCount: it.carryCount ?? 0,
        },
      });
    }
    // Yesterday's unfinished items are now carried (or deferred back to their queues)
    if (prevPlan && carryRows.length) await tx.planItem.updateMany({ where: { id: { in: carryRows.map((r) => r.id) } }, data: { status: "CARRIED" } });
    if (ci.skipContest) {
      const ids = input.contests.map((c) => c.contestId);
      if (ids.length) await tx.contest.updateMany({ where: { id: { in: ids } }, data: { virtual: true } });
    }
    return p;
  });
  return { plan, out, replanned };
}

// ───────── side effects of ticking ─────────
export async function applyItemDone(db: PrismaClient, itemId: number, done: boolean) {
  const item = await db.planItem.findUniqueOrThrow({ where: { id: itemId } });
  await db.planItem.update({ where: { id: itemId }, data: { status: done ? "DONE" : "TODO", completedAt: done ? new Date() : null } });
  const fu = item.kind === "PREP" && item.topic?.startsWith("followup:") ? Number(item.topic.slice(9)) : null;
  if (fu) await db.followUp.updateMany({ where: { id: fu }, data: { status: done ? "DONE" : "OPEN", doneAt: done ? new Date() : null } });
  if (!done) {
    if (item.upsolveId) await db.upsolve.update({ where: { id: item.upsolveId }, data: { status: "TODO", doneAt: null } });
    return;
  }
  const focusTime = item.focusMin >= 5 ? item.focusMin : undefined;
  if (item.kind === "DSA_NEW" && item.problemId) {
    const p = await db.problemProgress.findUnique({ where: { problemId: item.problemId } });
    if (!p || p.status === "NOT_STARTED")
      await db.problemProgress.upsert({
        where: { problemId: item.problemId },
        create: { problemId: item.problemId, status: "SOLVED", solvedAt: new Date(), solvedVia: "PLAN", timeTakenMin: focusTime },
        update: { status: "SOLVED", solvedAt: new Date(), solvedVia: "PLAN", timeTakenMin: focusTime },
      });
    // Timed in focus mode: record how long it took (feeds the learning-speed model), unless already known.
    else if (focusTime && p.timeTakenMin == null) await db.problemProgress.update({ where: { problemId: item.problemId }, data: { timeTakenMin: focusTime } });
  }
  if (item.upsolveId) await db.upsolve.update({ where: { id: item.upsolveId }, data: { status: "DONE", doneAt: new Date() } });
  if (item.contestId) await db.contest.update({ where: { id: item.contestId }, data: { participated: true, registered: true } });
  if (item.milestoneId) {
    const m = await db.milestone.findUnique({ where: { id: item.milestoneId } });
    if (m?.status === "NOT_STARTED") await db.milestone.update({ where: { id: m.id }, data: { status: "IN_PROGRESS" } });
  }
}

/** A BarberBook task is finished (not just today's session). */
export async function finishTask(db: PrismaClient, taskId: number, done: boolean) {
  const t = await db.milestoneTask.update({ where: { id: taskId }, data: { done, doneAt: done ? new Date() : null }, include: { milestone: { include: { tasks: true } } } });
  const m = t.milestone;
  const allDone = m.tasks.every((x) => x.done);
  if (m.status !== "VERIFIED") {
    const status = allDone ? "DONE" : m.tasks.some((x) => x.done) ? "IN_PROGRESS" : m.status === "DONE" ? "IN_PROGRESS" : m.status;
    if (status !== m.status) await db.milestone.update({ where: { id: m.id }, data: { status } });
  }
  return { milestoneDone: allDone };
}

/** After sync / revision: tick today's plan items whose work is already done. */
export async function autoTickToday(db: PrismaClient, now = new Date()) {
  const date = istMidnight(istYmd(now));
  const plan = await db.dailyPlan.findUnique({ where: { date }, include: { items: { where: { status: "TODO" } } } });
  if (!plan) return 0;
  let n = 0;
  for (const i of plan.items) {
    if (!i.problemId) continue;
    const p = await db.problemProgress.findUnique({ where: { problemId: i.problemId } });
    const doneNew = i.kind === "DSA_NEW" && p && p.status !== "NOT_STARTED";
    const doneRev = i.kind === "DSA_REVISION" && p?.lastRevisedAt && p.lastRevisedAt >= date;
    if (doneNew || doneRev) {
      await db.planItem.update({ where: { id: i.id }, data: { status: "DONE", completedAt: new Date() } });
      n++;
    }
  }
  return n;
}
