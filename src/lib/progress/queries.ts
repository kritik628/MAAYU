import { connection } from "next/server";
import { db, parseJsonArray } from "@/lib/db";
import { computeReadiness, type Readiness, type Tier } from "@/lib/readiness";
import { csOverall, csScores } from "@/lib/tests/cs";
import { mockStats } from "@/lib/mocks/service";
import { currentStreak } from "@/lib/sync/match";
import { endOfTodayIst } from "@/lib/revision/queries";
import { daysUntil } from "@/lib/time";

const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** Monday (IST) of the week containing d, as YYYY-MM-DD. */
export function weekStart(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export interface WeakTopic {
  topic: string;
  score: number; // higher = weaker
  evidence: string[];
}

export async function getProgress() {
  await connection();
  const now = new Date();
  const today = istYmd(now);

  const [profile, activity, problems, steps, lcLog, contests, attempts, subs, lcCache, milestones] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 } }),
    db.activityDay.findMany(),
    db.problem.findMany({ where: { source: "A2Z", kind: "PRACTICE" }, select: { id: true, stepId: true, topicTags: true, leetcodeSlug: true, progress: true } }),
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } }),
    db.syncLog.findFirst({ where: { source: "LEETCODE", ok: true }, orderBy: { id: "desc" } }),
    db.contest.findMany({ where: { participated: true, ratingAfter: { not: null } }, orderBy: { startTime: "asc" } }),
    db.revisionAttempt.findMany({ include: { problem: { select: { step: { select: { title: true } } } } } }),
    db.submission.findMany({ where: { platform: "LEETCODE" } }),
    db.lcQuestion.findMany(),
    db.milestone.findMany(),
  ]);

  // Activity: submissions per IST day (both platforms)
  const perDay = new Map<string, number>();
  for (const a of activity) perDay.set(a.date, (perDay.get(a.date) ?? 0) + a.submissions);
  const activeDates = new Set([...perDay].filter(([, n]) => n > 0).map(([d]) => d));
  const lc = lcLog?.dataJson ? (JSON.parse(lcLog.dataJson) as { solved: { all: number; easy: number; medium: number; hard: number }; streak: number; tags: { tag: string; solved: number; level: string }[] }) : null;
  const streak = currentStreak(activeDates, today);

  // Last 26 weeks of days for the calendar
  const days: { date: string; n: number }[] = [];
  const start = new Date(`${weekStart(today)}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 25 * 7);
  for (const d = new Date(start); d.toISOString().slice(0, 10) <= today; d.setUTCDate(d.getUTCDate() + 1)) {
    const ymd = d.toISOString().slice(0, 10);
    days.push({ date: ymd, n: perDay.get(ymd) ?? 0 });
  }
  const last7 = days.slice(-7).reduce((a, d) => a + d.n, 0);
  const activeLast30 = days.slice(-30).filter((d) => d.n > 0).length;

  // A2Z solved per week (from solvedAt), last 12 weeks
  const weeks: { week: string; solved: number }[] = [];
  const thisWeek = weekStart(today);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${thisWeek}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i * 7);
    weeks.push({ week: d.toISOString().slice(0, 10), solved: 0 });
  }
  for (const p of problems) {
    if (!p.progress?.solvedAt || p.progress.status === "NOT_STARTED") continue;
    const w = weeks.find((x) => x.week === weekStart(istYmd(p.progress!.solvedAt!)));
    if (w) w.solved++;
  }

  // Sheet coverage
  const solvedP = problems.filter((p) => p.progress && p.progress.status !== "NOT_STARTED");
  const revised = solvedP.filter((p) => p.progress!.revisionCount > 0 || ["REVISED", "MASTERED"].includes(p.progress!.status));
  const stepRows = steps.map((s) => {
    const ps = problems.filter((p) => p.stepId === s.id);
    const sv = ps.filter((p) => p.progress && p.progress.status !== "NOT_STARTED");
    return { order: s.order, title: s.title, total: ps.length, solved: sv.length };
  });
  const due = problems.filter((p) => p.progress?.nextReviewAt && p.progress.nextReviewAt <= endOfTodayIst(now)).length;

  // Weak topics: combine signals, each with its evidence
  const weak = new Map<string, WeakTopic>();
  const bump = (topic: string, by: number, why: string) => {
    const w = weak.get(topic) ?? { topic, score: 0, evidence: [] };
    w.score += by;
    w.evidence.push(why);
    weak.set(topic, w);
  };
  // 1. Revision: forgot/partial by A2Z step
  const byStep = new Map<string, { forgot: number; partial: number; total: number }>();
  for (const a of attempts) {
    const k = a.problem.step?.title ?? "?";
    const s = byStep.get(k) ?? { forgot: 0, partial: 0, total: 0 };
    s.total++;
    if (a.result === "FORGOT") s.forgot++;
    if (a.result === "PARTIAL") s.partial++;
    byStep.set(k, s);
  }
  for (const [k, s] of byStep) if (s.forgot + s.partial > 0) bump(k, (s.forgot * 2 + s.partial) / Math.max(1, s.total) * 3, `${s.forgot} forgot, ${s.partial} partial of ${s.total} revisions`);
  // 2. Self-ratings on the sheet
  const struggled = new Map<string, number>();
  for (const p of solvedP) {
    if (p.progress!.selfRating === "STRUGGLED" || p.progress!.selfRating === "NEEDED_SOLUTION") {
      const t = steps.find((s) => s.id === p.stepId)?.title ?? "?";
      struggled.set(t, (struggled.get(t) ?? 0) + 1);
    }
  }
  for (const [t, n] of struggled) bump(t, n * 0.8, `${n} marked struggled / needed solution`);
  // 3. LeetCode verdict failure rate by tag (recent submissions)
  const tagsBySlug = new Map(lcCache.map((q) => [q.slug, parseJsonArray(q.tags)]));
  const tagStats = new Map<string, { bad: number; total: number }>();
  for (const s of subs) {
    for (const t of tagsBySlug.get(s.problemSlug) ?? []) {
      const x = tagStats.get(t) ?? { bad: 0, total: 0 };
      x.total++;
      if (s.verdict !== "AC") x.bad++;
      tagStats.set(t, x);
    }
  }
  for (const [t, x] of tagStats) if (x.total >= 3 && x.bad / x.total >= 0.5) bump(t, (x.bad / x.total) * 2, `${x.bad}/${x.total} recent LeetCode submissions not accepted`);
  // 4. Low LeetCode tag counts in interview-critical topics
  const critical = ["Dynamic Programming", "Graph Theory", "Tree", "Binary Search", "Sliding Window", "Heap (Priority Queue)", "Backtracking", "Trie", "Union-Find"]; // LeetCode tag names; tags with 0 solved are omitted by LeetCode
  const tagCount = new Map(lc?.tags.map((t) => [t.tag, t.solved]) ?? []);
  for (const t of critical) {
    const n = tagCount.get(t) ?? 0;
    if (n < 15) bump(t, (15 - n) / 15 * 1.5, `only ${n} solved on LeetCode (aim ≥15–25 for Amazon)`);
  }
  const weakTopics = [...weak.values()].sort((a, b) => b.score - a.score).slice(0, 6);

  // Readiness
  const [cs, recentTests, oas, mk] = await Promise.all([
    csScores(db),
    db.stepTest.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, take: 6, select: { score: true } }),
    db.oaSim.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, select: { kind: true, score: true } }),
    mockStats(db),
  ]);
  const lcRating = contests.filter((c) => c.platform === "LEETCODE").at(-1)?.ratingAfter ?? null;
  const input = {
    a2zTotal: problems.length,
    a2zSolved: solvedP.length,
    a2zRevised: revised.length,
    stepCoverage: stepRows.filter((s) => s.total > 0).map((s) => ({ title: s.title, solved: s.solved / s.total })),
    contestRating: lcRating,
    milestonesTotal: milestones.length,
    milestonesVerified: milestones.filter((m) => m.status === "VERIFIED").length,
    csScore: csOverall(cs),
    csBySubject: cs,
    tests: {
      recent: recentTests.length ? recentTests.reduce((a, t) => a + (t.score ?? 0), 0) / recentTests.length : null,
      count: recentTests.length,
      oa: { AMAZON: oas.find((o) => o.kind === "AMAZON")?.score ?? null, FINTECH: oas.find((o) => o.kind === "FINTECH")?.score ?? null },
    },
    mocks: { recent: mk.recent, count: mk.count, humans: mk.humans },
  };
  const readiness: Readiness[] = (["AMAZON", "PRODUCT", "FINTECH", "STARTUP"] as Tier[]).map((t) => computeReadiness(t, input));

  const ratings = {
    LEETCODE: contests.filter((c) => c.platform === "LEETCODE").map((c) => ({ date: istYmd(c.startTime), name: c.name, rating: c.ratingAfter! })),
    CODEFORCES: contests.filter((c) => c.platform === "CODEFORCES").map((c) => ({ date: istYmd(c.startTime), name: c.name, rating: c.ratingAfter! })),
  };

  const daysLeft = profile?.placementSeasonStart ? daysUntil(profile.placementSeasonStart, now) : null;
  return {
    today,
    daysLeft,
    streak,
    lcStreak: lc?.streak ?? null,
    lcSolved: lc?.solved ?? null,
    last7,
    activeLast30,
    days,
    weeks,
    sheet: { total: problems.length, solved: solvedP.length, revised: revised.length, due },
    stepRows,
    weakTopics,
    readiness,
    ratings,
    hasCfHandle: !!(profile?.codeforcesHandle || process.env.CODEFORCES_HANDLE),
  };
}

export type ProgressData = Awaited<ReturnType<typeof getProgress>>;
