/**
 * Minimal client for LeetCode's public (unofficial) GraphQL endpoint.
 * Phase 2 extends this with profile/submission/contest queries.
 * The endpoint is unofficial: every call can fail, so callers get typed errors, not crashes.
 */

export const LC_GRAPHQL = "https://leetcode.com/graphql";

export class LeetCodeError extends Error {}

export async function lcQuery<T>(query: string, variables: Record<string, unknown> = {}, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(LC_GRAPHQL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          referer: "https://leetcode.com",
          "user-agent": "Mozilla/5.0 (senior-prep-app)",
        },
        body: JSON.stringify({ query, variables }),
      });
      if (res.status === 429 || res.status >= 500) throw new LeetCodeError(`HTTP ${res.status}`);
      if (!res.ok) throw new LeetCodeError(`HTTP ${res.status}`);
      const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
      if (json.errors?.length && !json.data) throw new LeetCodeError(json.errors.map((e) => e.message).join("; "));
      return json.data as T;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new LeetCodeError(String(lastErr));
}

export interface LcQuestion {
  slug: string;
  frontendId: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  isPaidOnly: boolean;
}

/** Look up many problems by slug, batched with GraphQL aliases. Missing slugs map to null. */
export async function getQuestions(slugs: string[], batchSize = 40): Promise<Map<string, LcQuestion | null>> {
  const out = new Map<string, LcQuestion | null>();
  for (let i = 0; i < slugs.length; i += batchSize) {
    const batch = slugs.slice(i, i + batchSize);
    const fields = batch
      .map((s, j) => `q${j}: question(titleSlug: ${JSON.stringify(s)}) { titleSlug questionFrontendId title difficulty isPaidOnly }`)
      .join("\n");
    const data = await lcQuery<Record<string, null | { titleSlug: string; questionFrontendId: string; title: string; difficulty: LcQuestion["difficulty"]; isPaidOnly: boolean }>>(`query { ${fields} }`);
    batch.forEach((s, j) => {
      const q = data?.[`q${j}`];
      out.set(s, q ? { slug: q.titleSlug, frontendId: q.questionFrontendId, title: q.title, difficulty: q.difficulty, isPaidOnly: q.isPaidOnly } : null);
    });
    if (i + batchSize < slugs.length) await new Promise((r) => setTimeout(r, 400));
  }
  return out;
}

// ───────────── Phase 2: profile, submissions, contests ─────────────

export interface LcProfile {
  solved: { all: number; easy: number; medium: number; hard: number };
  tags: { tag: string; solved: number; level: "fundamental" | "intermediate" | "advanced" }[];
  streak: number;
  totalActiveDays: number;
  /** unix-seconds (UTC midnight) → submissions that day, last ~12 months */
  calendar: Record<string, number>;
}

export async function getProfile(username: string): Promise<LcProfile> {
  type Tag = { tagName: string; problemsSolved: number };
  const d = await lcQuery<{
    matchedUser: null | {
      submitStatsGlobal: { acSubmissionNum: { difficulty: string; count: number }[] };
      tagProblemCounts: { fundamental: Tag[]; intermediate: Tag[]; advanced: Tag[] };
      userCalendar: { streak: number; totalActiveDays: number; submissionCalendar: string };
    };
  }>(
    `query($u: String!) { matchedUser(username: $u) {
      submitStatsGlobal { acSubmissionNum { difficulty count } }
      tagProblemCounts { fundamental { tagName problemsSolved } intermediate { tagName problemsSolved } advanced { tagName problemsSolved } }
      userCalendar { streak totalActiveDays submissionCalendar }
    } }`,
    { u: username },
  );
  const u = d.matchedUser;
  if (!u) throw new LeetCodeError(`LeetCode user "${username}" not found`);
  const n = (k: string) => u.submitStatsGlobal.acSubmissionNum.find((x) => x.difficulty === k)?.count ?? 0;
  const tags = (["fundamental", "intermediate", "advanced"] as const).flatMap((level) =>
    u.tagProblemCounts[level].map((t) => ({ tag: t.tagName, solved: t.problemsSolved, level })),
  );
  let calendar: Record<string, number> = {};
  try {
    calendar = JSON.parse(u.userCalendar.submissionCalendar || "{}");
  } catch {
    /* ignore */
  }
  return {
    solved: { all: n("All"), easy: n("Easy"), medium: n("Medium"), hard: n("Hard") },
    tags,
    streak: u.userCalendar.streak,
    totalActiveDays: u.userCalendar.totalActiveDays,
    calendar,
  };
}

export interface LcSubmission {
  id: string;
  title: string;
  titleSlug: string;
  timestamp: number; // unix seconds
  status: string; // "Accepted", "Wrong Answer", ...
  lang: string | null;
}

/** Public API: only the latest 20 submissions (any verdict) are available. */
export async function getRecentSubmissions(username: string): Promise<LcSubmission[]> {
  const d = await lcQuery<{
    recentSubmissionList: { id: string; title: string; titleSlug: string; timestamp: string; statusDisplay: string; lang: string }[] | null;
    recentAcSubmissionList: { id: string; title: string; titleSlug: string; timestamp: string }[] | null;
  }>(
    `query($u: String!) {
      recentSubmissionList(username: $u, limit: 20) { id title titleSlug timestamp statusDisplay lang }
      recentAcSubmissionList(username: $u, limit: 20) { id title titleSlug timestamp }
    }`,
    { u: username },
  );
  const byId = new Map<string, LcSubmission>();
  for (const s of d.recentSubmissionList ?? [])
    byId.set(s.id, { id: s.id, title: s.title, titleSlug: s.titleSlug, timestamp: Number(s.timestamp), status: s.statusDisplay, lang: s.lang });
  for (const s of d.recentAcSubmissionList ?? [])
    if (!byId.has(s.id)) byId.set(s.id, { id: s.id, title: s.title, titleSlug: s.titleSlug, timestamp: Number(s.timestamp), status: "Accepted", lang: null });
  return [...byId.values()];
}

export interface LcContestEntry {
  title: string;
  slug: string;
  startTime: number;
  attended: boolean;
  rating: number;
  ranking: number;
  problemsSolved: number;
  totalProblems: number;
  finishTimeInSeconds: number;
}

export const lcContestSlug = (title: string) => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function getContestHistory(username: string): Promise<{ rating: number | null; attended: number; history: LcContestEntry[] }> {
  const d = await lcQuery<{
    userContestRanking: null | { rating: number; attendedContestsCount: number };
    userContestRankingHistory: null | {
      attended: boolean;
      rating: number;
      ranking: number;
      problemsSolved: number;
      totalProblems: number;
      finishTimeInSeconds: number;
      contest: { title: string; startTime: number };
    }[];
  }>(
    `query($u: String!) {
      userContestRanking(username: $u) { rating attendedContestsCount }
      userContestRankingHistory(username: $u) { attended rating ranking problemsSolved totalProblems finishTimeInSeconds contest { title startTime } }
    }`,
    { u: username },
  );
  const history = (d.userContestRankingHistory ?? []).map((h) => ({
    title: h.contest.title,
    slug: lcContestSlug(h.contest.title),
    startTime: h.contest.startTime,
    attended: h.attended,
    rating: h.rating,
    ranking: h.ranking,
    problemsSolved: h.problemsSolved,
    totalProblems: h.totalProblems,
    finishTimeInSeconds: h.finishTimeInSeconds,
  }));
  return { rating: d.userContestRanking?.rating ?? null, attended: d.userContestRanking?.attendedContestsCount ?? history.filter((h) => h.attended).length, history };
}

export async function getUpcomingContests(): Promise<{ title: string; slug: string; startTime: number; duration: number }[]> {
  const d = await lcQuery<{ upcomingContests: { title: string; titleSlug: string; startTime: number; duration: number }[] }>(
    `{ upcomingContests { title titleSlug startTime duration } }`,
  );
  return (d.upcomingContests ?? []).map((c) => ({ title: c.title, slug: c.titleSlug, startTime: c.startTime, duration: c.duration }));
}

export async function getContestQuestions(contestSlug: string): Promise<{ title: string; slug: string; credit: number }[]> {
  const d = await lcQuery<{ contestQuestionList: { title: string; titleSlug: string; credit: number }[] | null }>(
    `query($s: String!) { contestQuestionList(contestSlug: $s) { title titleSlug credit } }`,
    { s: contestSlug },
  );
  return (d.contestQuestionList ?? []).map((q) => ({ title: q.title, slug: q.titleSlug, credit: q.credit }));
}

export interface LcQuestionMeta {
  slug: string;
  frontendId: string;
  title: string;
  difficulty: string;
  isPaidOnly: boolean;
  tags: string[];
}

/** Batched metadata (incl. topic tags) for many slugs. */
export async function getQuestionMeta(slugs: string[], batchSize = 40): Promise<Map<string, LcQuestionMeta | null>> {
  const out = new Map<string, LcQuestionMeta | null>();
  for (let i = 0; i < slugs.length; i += batchSize) {
    const batch = slugs.slice(i, i + batchSize);
    const fields = batch
      .map((s, j) => `q${j}: question(titleSlug: ${JSON.stringify(s)}) { titleSlug questionFrontendId title difficulty isPaidOnly topicTags { name } }`)
      .join("\n");
    const data = await lcQuery<Record<string, null | { titleSlug: string; questionFrontendId: string; title: string; difficulty: string; isPaidOnly: boolean; topicTags: { name: string }[] }>>(
      `query { ${fields} }`,
    );
    batch.forEach((s, j) => {
      const q = data?.[`q${j}`];
      out.set(s, q ? { slug: q.titleSlug, frontendId: q.questionFrontendId, title: q.title, difficulty: q.difficulty, isPaidOnly: q.isPaidOnly, tags: q.topicTags.map((t) => t.name) } : null);
    });
    if (i + batchSize < slugs.length) await new Promise((r) => setTimeout(r, 400));
  }
  return out;
}

/**
 * Optional full backfill of every problem you've solved. Needs your own LEETCODE_SESSION
 * cookie in .env (read-only use). Without it, only the latest 20 accepted problems are visible.
 */
export async function getAllSolvedSlugs(session: string): Promise<string[]> {
  const slugs: string[] = [];
  const limit = 100;
  for (let skip = 0; skip < 5000; skip += limit) {
    const res = await fetch(LC_GRAPHQL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        referer: "https://leetcode.com/progress/",
        "user-agent": "Mozilla/5.0 (senior-prep-app)",
        cookie: `LEETCODE_SESSION=${session}`,
      },
      body: JSON.stringify({
        query: `query($f: UserProgressQuestionListInput) { userProgressQuestionList(filters: $f) { totalNum questions { titleSlug lastResult } } }`,
        variables: { f: { skip, limit } },
      }),
    });
    if (!res.ok) throw new LeetCodeError(`progress list HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: { userProgressQuestionList: null | { totalNum: number; questions: { titleSlug: string; lastResult: string }[] } };
      errors?: { message: string }[];
    };
    const list = json.data?.userProgressQuestionList;
    if (!list) throw new LeetCodeError(json.errors?.[0]?.message ?? "session not accepted (expired cookie?)");
    for (const q of list.questions) if (q.lastResult === "AC") slugs.push(q.titleSlug);
    if (skip + limit >= list.totalNum) break;
  }
  return slugs;
}
