import type { PrismaClient } from "@prisma/client";
import { getContestQuestions, getQuestionMeta } from "@/lib/leetcode/client";
import { getStandings, getUserStatus } from "@/lib/codeforces/client";
import { VERDICT } from "@/lib/codeforces/client";
import { aiEnabled, lastAiModel, reviewContest } from "@/lib/ai/senior";
import { analyzeCodeforces, analyzeLeetCode, upsolveDate, type ContestAnalysis } from "./analyze";
import { parseJsonArray } from "@/lib/db";

/** Analyze one finished contest you took part in. Idempotent. */
export async function analyzeContest(db: PrismaClient, contestId: number, opts: { cfHandle?: string | null; withAi?: boolean } = {}) {
  const c = await db.contest.findUniqueOrThrow({ where: { id: contestId } });
  const end = new Date(c.startTime.getTime() + c.durationSec * 1000);
  const earlier = await db.contest.findMany({
    where: { platform: c.platform, participated: true, startTime: { lt: c.startTime } },
    orderBy: { startTime: "asc" },
    select: { solved: true, ratingAfter: true },
  });

  let analysis: ContestAnalysis;
  if (c.platform === "LEETCODE") {
    const questions = await getContestQuestions(c.externalId);
    // Use cached metadata, fetch the rest
    const cached = await db.lcQuestion.findMany({ where: { slug: { in: questions.map((q) => q.slug) } } });
    const meta = new Map(cached.map((q) => [q.slug, { difficulty: q.difficulty, tags: parseJsonArray(q.tags) }]));
    const missing = questions.map((q) => q.slug).filter((s) => !meta.has(s));
    if (missing.length) {
      for (const [slug, m] of await getQuestionMeta(missing)) {
        if (!m) continue;
        meta.set(slug, { difficulty: m.difficulty, tags: m.tags });
        await db.lcQuestion.upsert({
          where: { slug },
          create: { slug, frontendId: m.frontendId, title: m.title, difficulty: m.difficulty, isPaidOnly: m.isPaidOnly, tags: JSON.stringify(m.tags) },
          update: { difficulty: m.difficulty, tags: JSON.stringify(m.tags) },
        });
      }
    }
    const subs = await db.submission.findMany({
      where: { platform: "LEETCODE", submittedAt: { gte: c.startTime, lte: end }, problemSlug: { in: questions.map((q) => q.slug) } },
    });
    analysis = analyzeLeetCode({
      name: c.name,
      start: c.startTime,
      durationSec: c.durationSec,
      questions,
      meta,
      submissions: subs.map((s) => ({ key: s.problemSlug, at: s.submittedAt, verdict: s.verdict })),
      rank: c.rank,
      ratingBefore: c.ratingBefore,
      ratingAfter: c.ratingAfter,
      solvedReported: c.solved,
      history: earlier,
    });
  } else {
    if (!opts.cfHandle) throw new Error("Codeforces handle not set");
    const id = Number(c.externalId);
    const standings = await getStandings(id, opts.cfHandle);
    const mine = (await getUserStatus(opts.cfHandle, 300)).filter((s) => s.contestId === id && s.author.participantType === "CONTESTANT");
    const start = standings.contest.startTimeSeconds ? new Date(standings.contest.startTimeSeconds * 1000) : c.startTime;
    analysis = analyzeCodeforces({
      contestId: id,
      name: c.name,
      start,
      durationSec: standings.contest.durationSeconds,
      problems: standings.problems,
      submissions: mine.map((s) => ({ key: `${id}${s.problem.index}`, at: new Date(s.creationTimeSeconds * 1000), verdict: VERDICT[s.verdict ?? ""] ?? s.verdict ?? "?" })),
      rank: c.rank ?? standings.rows[0]?.rank ?? null,
      ratingBefore: c.ratingBefore,
      ratingAfter: c.ratingAfter,
      history: earlier,
    });
  }

  // Queue upsolves for the day after the contest.
  const when = upsolveDate(end);
  for (const p of analysis.problems.filter((x) => !x.solved)) {
    await db.upsolve.upsert({
      where: { contestId_problemKey: { contestId: c.id, problemKey: p.key } },
      create: {
        contestId: c.id,
        problemKey: p.key,
        title: `${p.label}. ${p.title}`,
        url: p.url,
        editorialUrl: p.editorialUrl,
        topics: JSON.stringify(p.topics),
        difficulty: p.difficulty,
        scheduledFor: when,
      },
      update: { topics: JSON.stringify(p.topics), difficulty: p.difficulty },
    });
  }

  let reviewMd: string | null = c.reviewMd;
  if (opts.withAi !== false && aiEnabled()) {
    const profile = await db.profile.findUnique({ where: { id: 1 }, select: { name: true, primaryGoal: true, dsaLevel: true, language: true, weakTopics: true } });
    const review = await reviewContest(analysis, profile);
    await db.aiReview.create({ data: { kind: "CONTEST", refId: String(c.id), model: lastAiModel(), inputJson: JSON.stringify(analysis), outputJson: JSON.stringify(review) } });
    reviewMd = JSON.stringify(review);
  }

  await db.contest.update({ where: { id: c.id }, data: { analysisJson: JSON.stringify(analysis), analyzedAt: new Date(), reviewMd } });
  return analysis;
}

/** Analyze every finished, participated contest that hasn't been analyzed yet (latest 5). */
export async function analyzePending(db: PrismaClient, cfHandle: string | null) {
  const pending = await db.contest.findMany({
    where: { participated: true, analyzedAt: null, startTime: { lt: new Date() }, ...(cfHandle ? {} : { platform: "LEETCODE" }) },
    orderBy: { startTime: "desc" },
    take: 5,
  });
  const done: string[] = [];
  const failed: string[] = [];
  for (const c of pending) {
    try {
      await analyzeContest(db, c.id, { cfHandle });
      done.push(c.name);
    } catch (e) {
      failed.push(`${c.name}: ${(e as Error).message}`);
    }
  }
  return { done, failed };
}
