/** Deterministic post-contest analysis (pure; the AI only writes the review on top of this). */

export interface ProblemOutcome {
  key: string; // LC slug or CF "2300C"
  label: string; // "Q1" / "C"
  title: string;
  url: string;
  editorialUrl: string | null;
  topics: string[];
  difficulty: string | null;
  solved: boolean;
  minutesToSolve: number | null; // from contest start
  wrongAttempts: number;
  verdicts: string[]; // non-AC verdicts in order, e.g. ["WA","TLE"]
}

export interface ContestAnalysis {
  platform: "LEETCODE" | "CODEFORCES";
  name: string;
  solved: number;
  total: number;
  rank: number | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
  problems: ProblemOutcome[];
  signals: string[]; // plain-language observations (speed, silly WAs, topics)
  dataGaps: string[]; // what we couldn't see, stated honestly
  comparison: { prevContests: number; avgSolvedBefore: number | null; ratingTrend: number[] };
}

export interface SubLite {
  key: string;
  at: Date;
  verdict: string;
}

function signalsFor(problems: ProblemOutcome[], durationMin: number): string[] {
  const s: string[] = [];
  const solved = problems.filter((p) => p.solved);
  const wrong = problems.reduce((a, p) => a + p.wrongAttempts, 0);
  if (!solved.length) s.push("Nothing accepted in contest time.");
  const first = solved.sort((a, b) => (a.minutesToSolve ?? 0) - (b.minutesToSolve ?? 0))[0];
  if (first?.minutesToSolve != null && first.minutesToSolve > 20) s.push(`Slow start: first AC at ${first.minutesToSolve} min (aim for ≤15 on the easiest problem).`);
  const wa = problems.flatMap((p) => p.verdicts).filter((v) => v === "WA").length;
  const tle = problems.flatMap((p) => p.verdicts).filter((v) => v === "TLE").length;
  if (wa >= 2) s.push(`${wa} wrong answers — check edge cases/overflow before submitting.`);
  if (tle >= 1) s.push(`${tle} TLE — complexity wasn't checked against constraints.`);
  const solvedAfterWrong = problems.filter((p) => p.solved && p.wrongAttempts > 0).length;
  if (solvedAfterWrong && wrong) s.push(`${solvedAfterWrong} problem(s) solved only after penalties (silly mistakes cost time/rank).`);
  const unsolvedTopics = [...new Set(problems.filter((p) => !p.solved).flatMap((p) => p.topics))];
  if (unsolvedTopics.length) s.push(`Unsolved topics: ${unsolvedTopics.slice(0, 6).join(", ")}.`);
  const last = solved.at(-1);
  if (last?.minutesToSolve != null && durationMin - last.minutesToSolve > 40 && problems.some((p) => !p.solved))
    s.push(`Last AC with ${durationMin - last.minutesToSolve} min left and problems still open — stuck time wasn't converted.`);
  return s;
}

function outcomes(
  problems: { key: string; label: string; title: string; url: string; editorialUrl: string | null; topics: string[]; difficulty: string | null }[],
  subs: SubLite[],
  start: Date,
): ProblemOutcome[] {
  return problems.map((p) => {
    const mine = subs.filter((s) => s.key === p.key).sort((a, b) => a.at.getTime() - b.at.getTime());
    const acIdx = mine.findIndex((s) => s.verdict === "AC");
    const before = acIdx >= 0 ? mine.slice(0, acIdx) : mine;
    const bad = before.filter((s) => s.verdict !== "AC" && s.verdict !== "CE");
    return {
      ...p,
      solved: acIdx >= 0,
      minutesToSolve: acIdx >= 0 ? Math.round((mine[acIdx].at.getTime() - start.getTime()) / 60000) : null,
      wrongAttempts: bad.length,
      verdicts: bad.map((s) => s.verdict),
    };
  });
}

export function analyzeLeetCode(input: {
  name: string;
  start: Date;
  durationSec: number;
  questions: { slug: string; title: string; credit: number }[];
  meta: Map<string, { difficulty: string | null; tags: string[] }>;
  submissions: SubLite[]; // already filtered to the contest window
  rank: number | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
  solvedReported: number | null; // from LeetCode's contest history
  history: { solved: number | null; ratingAfter: number | null }[]; // earlier contests, oldest first
}): ContestAnalysis {
  const probs = input.questions.map((q, i) => ({
    key: q.slug,
    label: `Q${i + 1}`,
    title: q.title,
    url: `https://leetcode.com/problems/${q.slug}/`,
    editorialUrl: `https://leetcode.com/problems/${q.slug}/editorial/`,
    topics: input.meta.get(q.slug)?.tags ?? [],
    difficulty: input.meta.get(q.slug)?.difficulty ?? null,
  }));
  let problems = outcomes(probs, input.submissions, input.start);
  const dataGaps: string[] = [];
  const seenSolved = problems.filter((p) => p.solved).length;
  if (input.solvedReported != null && input.solvedReported > seenSolved) {
    dataGaps.push(
      `LeetCode reports ${input.solvedReported} solved but only ${seenSolved} accepted submissions were visible (the public API shows just your last 20). Per-problem times may be incomplete — sync soon after each contest.`,
    );
  }
  if (input.solvedReported != null && input.solvedReported < seenSolved) {
    dataGaps.push(
      `LeetCode's official result says ${input.solvedReported} solved${input.rank ? "" : " with no rank"}, but you have accepted submissions on ${seenSolved} contest problem(s) inside the contest window. They didn't count officially — most likely you weren't registered or submitted from the problem page. Register before the start next time.`,
    );
  }
  if (!input.submissions.length) dataGaps.push("No submissions from the contest window were visible; verdict analysis is missing.");
  // If LeetCode says more were solved than we saw, don't push already-solved problems as upsolves blindly:
  // mark the easiest unseen ones solved (contest problems are ordered by difficulty).
  if (input.solvedReported != null && input.solvedReported > seenSolved) {
    let extra = input.solvedReported - seenSolved;
    problems = problems.map((p) => (!p.solved && extra-- > 0 ? { ...p, solved: true } : p));
  }
  // Official count when LeetCode reports one; the per-problem list still shows what you actually solved.
  const solved = input.solvedReported ?? problems.filter((p) => p.solved).length;
  if (input.rank === 0) input = { ...input, rank: null };
  const prev = input.history.filter((h) => h.solved != null);
  return {
    platform: "LEETCODE",
    name: input.name,
    solved,
    total: input.questions.length || 4,
    rank: input.rank,
    ratingBefore: input.ratingBefore,
    ratingAfter: input.ratingAfter,
    problems,
    signals: signalsFor(problems, input.durationSec / 60),
    dataGaps,
    comparison: {
      prevContests: prev.length,
      avgSolvedBefore: prev.length ? +(prev.reduce((a, h) => a + (h.solved ?? 0), 0) / prev.length).toFixed(2) : null,
      ratingTrend: input.history.map((h) => h.ratingAfter).filter((r): r is number => r != null),
    },
  };
}

export function analyzeCodeforces(input: {
  contestId: number;
  name: string;
  start: Date;
  durationSec: number;
  problems: { index: string; name: string; rating?: number; tags: string[] }[];
  submissions: SubLite[]; // contestant submissions in this contest (key = `${contestId}${index}`)
  rank: number | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
  history: { solved: number | null; ratingAfter: number | null }[];
}): ContestAnalysis {
  const probs = input.problems.map((p) => ({
    key: `${input.contestId}${p.index}`,
    label: p.index,
    title: p.name,
    url: `https://codeforces.com/contest/${input.contestId}/problem/${p.index}`,
    editorialUrl: `https://codeforces.com/contest/${input.contestId}`, // tutorial is linked in the contest sidebar
    topics: p.tags,
    difficulty: p.rating ? String(p.rating) : null,
  }));
  const problems = outcomes(probs, input.submissions, input.start);
  const prev = input.history.filter((h) => h.solved != null);
  return {
    platform: "CODEFORCES",
    name: input.name,
    solved: problems.filter((p) => p.solved).length,
    total: problems.length,
    rank: input.rank,
    ratingBefore: input.ratingBefore,
    ratingAfter: input.ratingAfter,
    problems,
    signals: signalsFor(problems, input.durationSec / 60),
    dataGaps: input.submissions.length ? [] : ["No contest submissions found for your handle."],
    comparison: {
      prevContests: prev.length,
      avgSolvedBefore: prev.length ? +(prev.reduce((a, h) => a + (h.solved ?? 0), 0) / prev.length).toFixed(2) : null,
      ratingTrend: input.history.map((h) => h.ratingAfter).filter((r): r is number => r != null),
    },
  };
}

/** Upsolve date: the IST day after the contest ends. */
export function upsolveDate(contestEnd: Date): Date {
  const ist = new Date(contestEnd.getTime() + 5.5 * 3600000);
  const ymd = ist.toISOString().slice(0, 10);
  const next = new Date(`${ymd}T00:00:00+05:30`);
  next.setDate(next.getDate() + 1);
  return next;
}
