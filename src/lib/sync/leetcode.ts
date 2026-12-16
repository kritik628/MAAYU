import type { PrismaClient } from "@prisma/client";
import {
  getAllSolvedSlugs,
  getContestHistory,
  getProfile,
  getQuestionMeta,
  getRecentSubmissions,
  getUpcomingContests,
  lcContestSlug,
} from "@/lib/leetcode/client";
import { calendarToDays, lcScheduleFallback, lcVerdict, matchSolved } from "./match";

export interface LcSyncResult {
  handle: string;
  solved: { all: number; easy: number; medium: number; hard: number };
  streak: number;
  rating: number | null;
  contestsAttended: number;
  newSubmissions: number;
  autoMarked: { title: string; via: "recent" | "backfill" }[];
  backfill: "not configured" | "ok" | string;
  upcoming: number;
  tags: { tag: string; solved: number; level: string }[];
}

/** Biweekly Contest 198 start (2026-12-19 20:00 IST) — anchor for the schedule fallback. */
const BIWEEKLY_ANCHOR = 1797690600;

export async function syncLeetCode(db: PrismaClient, handle: string, session?: string): Promise<LcSyncResult> {
  const [profile, subs, contests] = await Promise.all([getProfile(handle), getRecentSubmissions(handle), getContestHistory(handle)]);

  // 1. Daily activity (submissions/day from LeetCode's calendar)
  const days = calendarToDays(profile.calendar);
  await db.$transaction(
    days.map((d) =>
      db.activityDay.upsert({
        where: { date_platform: { date: d.date, platform: "LEETCODE" } },
        create: { date: d.date, platform: "LEETCODE", submissions: d.submissions },
        update: { submissions: d.submissions },
      }),
    ),
  );

  // 2. Submissions (latest 20 any-verdict + latest 20 accepted)
  const before = await db.submission.count({ where: { platform: "LEETCODE" } });
  await db.$transaction(
    subs.map((s) =>
      db.submission.upsert({
        where: { platform_externalId: { platform: "LEETCODE", externalId: s.id } },
        create: {
          platform: "LEETCODE",
          externalId: s.id,
          problemSlug: s.titleSlug,
          title: s.title,
          verdict: lcVerdict(s.status),
          language: s.lang,
          submittedAt: new Date(s.timestamp * 1000),
        },
        update: {},
      }),
    ),
  );
  const newSubmissions = (await db.submission.count({ where: { platform: "LEETCODE" } })) - before;

  // 3. Cache metadata (difficulty + topic tags) for any slug we've seen but not cached
  const seen = [...new Set(subs.map((s) => s.titleSlug))];
  const cached = new Set((await db.lcQuestion.findMany({ where: { slug: { in: seen } }, select: { slug: true } })).map((q) => q.slug));
  const missing = seen.filter((s) => !cached.has(s));
  if (missing.length) {
    const meta = await getQuestionMeta(missing);
    for (const [slug, m] of meta) {
      if (!m) continue;
      await db.lcQuestion.upsert({
        where: { slug },
        create: { slug, frontendId: m.frontendId, title: m.title, difficulty: m.difficulty, isPaidOnly: m.isPaidOnly, tags: JSON.stringify(m.tags) },
        update: { difficulty: m.difficulty, tags: JSON.stringify(m.tags) },
      });
    }
  }

  // 4. Auto-mark A2Z problems solved on LeetCode
  const accepted = new Map<string, Date | null>();
  for (const s of (await db.submission.findMany({ where: { platform: "LEETCODE", verdict: "AC" }, orderBy: { submittedAt: "asc" } }))) {
    if (!accepted.has(s.problemSlug)) accepted.set(s.problemSlug, s.submittedAt);
  }
  let backfill: LcSyncResult["backfill"] = "not configured";
  const fromBackfill = new Set<string>();
  if (session) {
    try {
      for (const slug of await getAllSolvedSlugs(session)) {
        if (!accepted.has(slug)) {
          accepted.set(slug, null);
          fromBackfill.add(slug);
        }
      }
      backfill = "ok";
    } catch (e) {
      backfill = `failed: ${(e as Error).message}`;
    }
  }
  const sheet = await db.problem.findMany({
    where: { leetcodeSlug: { not: null } },
    select: { id: true, title: true, leetcodeSlug: true, progress: { select: { status: true, solvedAt: true } } },
  });
  const marks = matchSolved(
    sheet.map((p) => ({ id: p.id, leetcodeSlug: p.leetcodeSlug, status: p.progress?.status ?? "NOT_STARTED", solvedAt: p.progress?.solvedAt ?? null })),
    accepted,
  );
  const titles = new Map(sheet.map((p) => [p.id, p]));
  for (const m of marks) {
    await db.problemProgress.upsert({
      where: { problemId: m.problemId },
      create: { problemId: m.problemId, status: "SOLVED", solvedAt: m.solvedAt, solvedVia: "LEETCODE_SYNC" },
      update: { status: "SOLVED", solvedAt: m.solvedAt, solvedVia: "LEETCODE_SYNC" },
    });
  }

  // 5. Contest history → Contest rows (participation + rating)
  let prevRating: number | null = null;
  for (const h of contests.history) {
    const data = {
      name: h.title,
      kind: /biweekly/i.test(h.title) ? "BIWEEKLY" : "WEEKLY",
      startTime: new Date(h.startTime * 1000),
      durationSec: 5400,
      url: `https://leetcode.com/contest/${h.slug}/`,
      registerUrl: `https://leetcode.com/contest/${h.slug}/`,
    };
    const result = h.attended
      ? {
          participated: true,
          registered: true,
          solved: h.problemsSolved,
          totalProblems: h.totalProblems,
          rank: h.ranking || null,
          ratingBefore: prevRating !== null ? Math.round(prevRating) : null,
          ratingAfter: Math.round(h.rating),
        }
      : {};
    await db.contest.upsert({
      where: { platform_externalId: { platform: "LEETCODE", externalId: h.slug } },
      create: { platform: "LEETCODE", externalId: h.slug, ...data, ...result },
      update: result,
    });
    if (h.attended) prevRating = h.rating;
  }

  // 6. Upcoming contests (GraphQL, else the fixed weekly/biweekly schedule)
  let upcoming: { slug: string; title: string; start: Date; duration: number }[] = [];
  try {
    upcoming = (await getUpcomingContests()).map((c) => ({ slug: c.slug, title: c.title, start: new Date(c.startTime * 1000), duration: c.duration }));
  } catch {
    upcoming = [];
  }
  if (!upcoming.length) {
    // Numbering is unknown in fallback mode; name by date.
    upcoming = lcScheduleFallback(new Date(), 21, BIWEEKLY_ANCHOR).map((c) => {
      const title = `${c.kind === "WEEKLY" ? "Weekly" : "Biweekly"} Contest (${c.start.toISOString().slice(0, 10)})`;
      return { slug: lcContestSlug(title), title, start: c.start, duration: 5400 };
    });
  }
  for (const c of upcoming) {
    await db.contest.upsert({
      where: { platform_externalId: { platform: "LEETCODE", externalId: c.slug } },
      create: {
        platform: "LEETCODE",
        externalId: c.slug,
        name: c.title,
        kind: /biweekly/i.test(c.title) ? "BIWEEKLY" : "WEEKLY",
        startTime: c.start,
        durationSec: c.duration,
        url: `https://leetcode.com/contest/${c.slug}/`,
        registerUrl: `https://leetcode.com/contest/${c.slug}/`,
      },
      update: { name: c.title, startTime: c.start, durationSec: c.duration },
    });
  }

  return {
    handle,
    solved: profile.solved,
    streak: profile.streak,
    rating: contests.rating,
    contestsAttended: contests.attended,
    newSubmissions,
    autoMarked: marks.map((m) => {
      const p = titles.get(m.problemId)!;
      return { title: p.title, via: fromBackfill.has(p.leetcodeSlug ?? "") ? "backfill" : "recent" };
    }),
    backfill,
    upcoming: upcoming.length,
    tags: profile.tags,
  };
}
