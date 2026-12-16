import type { PrismaClient } from "@prisma/client";
import { getContests, getUserInfo, getUserRating, getUserStatus, isTargetCfContest, VERDICT } from "@/lib/codeforces/client";

export interface CfSyncResult {
  handle: string;
  rating: number | null;
  maxRating: number | null;
  rank: string | null;
  contestsRated: number;
  newSubmissions: number;
  upcoming: number;
}

const day = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 10);

/** Upcoming Div 2/3/4 + Educational rounds (no handle needed). */
export async function syncCfCalendar(db: PrismaClient): Promise<number> {
  const all = await getContests();
  const upcoming = all.filter((c) => c.phase === "BEFORE" && c.startTimeSeconds && isTargetCfContest(c.name));
  for (const c of upcoming) {
    await db.contest.upsert({
      where: { platform_externalId: { platform: "CODEFORCES", externalId: String(c.id) } },
      create: {
        platform: "CODEFORCES",
        externalId: String(c.id),
        name: c.name,
        kind: isTargetCfContest(c.name),
        startTime: new Date(c.startTimeSeconds! * 1000),
        durationSec: c.durationSeconds,
        url: `https://codeforces.com/contest/${c.id}`,
        registerUrl: `https://codeforces.com/contestRegistration/${c.id}`,
      },
      update: { name: c.name, startTime: new Date(c.startTimeSeconds! * 1000), durationSec: c.durationSeconds },
    });
  }
  return upcoming.length;
}

export async function syncCodeforces(db: PrismaClient, handle: string): Promise<CfSyncResult> {
  const info = await getUserInfo(handle);
  const ratings = await getUserRating(handle);
  const subs = await getUserStatus(handle, 300);

  // Submissions
  const before = await db.submission.count({ where: { platform: "CODEFORCES" } });
  await db.$transaction(
    subs.map((s) =>
      db.submission.upsert({
        where: { platform_externalId: { platform: "CODEFORCES", externalId: String(s.id) } },
        create: {
          platform: "CODEFORCES",
          externalId: String(s.id),
          problemSlug: `${s.problem.contestId ?? ""}${s.problem.index}`,
          title: s.problem.name,
          verdict: VERDICT[s.verdict ?? ""] ?? s.verdict ?? "TESTING",
          language: s.programmingLanguage,
          submittedAt: new Date(s.creationTimeSeconds * 1000),
          contestId: s.contestId ? String(s.contestId) : null,
        },
        update: { verdict: VERDICT[s.verdict ?? ""] ?? s.verdict ?? "TESTING" },
      }),
    ),
  );
  const newSubmissions = (await db.submission.count({ where: { platform: "CODEFORCES" } })) - before;

  // Activity per day from CF submissions
  const perDay = new Map<string, number>();
  for (const s of subs) perDay.set(day(s.creationTimeSeconds), (perDay.get(day(s.creationTimeSeconds)) ?? 0) + 1);
  for (const [date, n] of perDay) {
    await db.activityDay.upsert({
      where: { date_platform: { date, platform: "CODEFORCES" } },
      create: { date, platform: "CODEFORCES", submissions: n },
      update: { submissions: n },
    });
  }

  // Rated contests → participation + rating
  for (const r of ratings) {
    const solved = new Set(subs.filter((s) => s.contestId === r.contestId && s.verdict === "OK" && s.author.participantType === "CONTESTANT").map((s) => s.problem.index)).size;
    await db.contest.upsert({
      where: { platform_externalId: { platform: "CODEFORCES", externalId: String(r.contestId) } },
      create: {
        platform: "CODEFORCES",
        externalId: String(r.contestId),
        name: r.contestName,
        kind: isTargetCfContest(r.contestName) ?? "OTHER",
        startTime: new Date(r.ratingUpdateTimeSeconds * 1000),
        durationSec: 7200,
        url: `https://codeforces.com/contest/${r.contestId}`,
        registered: true,
        participated: true,
        rank: r.rank,
        ratingBefore: r.oldRating,
        ratingAfter: r.newRating,
        solved,
      },
      update: { participated: true, registered: true, rank: r.rank, ratingBefore: r.oldRating, ratingAfter: r.newRating, solved },
    });
  }

  const upcoming = await syncCfCalendar(db);
  return {
    handle,
    rating: info.rating ?? null,
    maxRating: info.maxRating ?? null,
    rank: info.rank ?? null,
    contestsRated: ratings.length,
    newSubmissions,
    upcoming,
  };
}
