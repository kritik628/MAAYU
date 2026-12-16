/** Official Codeforces API (https://codeforces.com/apiHelp). Rate limit: ~1 call / 2s. */

const CF_API = "https://codeforces.com/api";
export class CodeforcesError extends Error {}

let lastCall = 0;
async function cf<T>(method: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
  const wait = lastCall + 2100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${CF_API}/${method}?${qs}`, { headers: { "user-agent": "senior-prep-app" } });
      const json = (await res.json()) as { status: "OK" | "FAILED"; result?: T; comment?: string };
      if (json.status !== "OK") throw new CodeforcesError(json.comment ?? `${method} failed`);
      return json.result as T;
    } catch (e) {
      lastErr = e;
      if (e instanceof CodeforcesError && /not found/i.test(e.message)) break;
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new CodeforcesError(String(lastErr));
}

export interface CfContest {
  id: number;
  name: string;
  type: string;
  phase: "BEFORE" | "CODING" | "PENDING_SYSTEM_TEST" | "SYSTEM_TEST" | "FINISHED";
  durationSeconds: number;
  startTimeSeconds?: number;
}
export interface CfProblem {
  contestId?: number;
  index: string;
  name: string;
  rating?: number;
  tags: string[];
}
export interface CfSubmission {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  relativeTimeSeconds: number;
  problem: CfProblem;
  author: { participantType: string };
  programmingLanguage: string;
  verdict?: string; // OK, WRONG_ANSWER, TIME_LIMIT_EXCEEDED, ...
}
export interface CfRatingChange {
  contestId: number;
  contestName: string;
  rank: number;
  ratingUpdateTimeSeconds: number;
  oldRating: number;
  newRating: number;
}
export interface CfStandings {
  contest: CfContest;
  problems: CfProblem[];
  rows: {
    rank: number;
    party: { participantType: string };
    problemResults: { points: number; rejectedAttemptCount: number; bestSubmissionTimeSeconds?: number }[];
  }[];
}

export const getContests = () => cf<CfContest[]>("contest.list", { gym: false });
export const getUserInfo = (handle: string) =>
  cf<{ handle: string; rating?: number; maxRating?: number; rank?: string }[]>("user.info", { handles: handle }).then((r) => r[0]);
export const getUserRating = (handle: string) => cf<CfRatingChange[]>("user.rating", { handle });
export const getUserStatus = (handle: string, count = 200) => cf<CfSubmission[]>("user.status", { handle, from: 1, count });
export const getStandings = (contestId: number, handle: string) =>
  cf<CfStandings>("contest.standings", { contestId, handles: handle, showUnofficial: true });

/** Div 2/3/4 and Educational rounds — the ones worth scheduling. */
export function isTargetCfContest(name: string): string | null {
  if (/div\.?\s*4/i.test(name)) return "DIV4";
  if (/div\.?\s*3/i.test(name)) return "DIV3";
  if (/educational/i.test(name)) return "EDU";
  if (/div\.?\s*2/i.test(name) && !/div\.?\s*1/i.test(name)) return "DIV2";
  if (/div\.?\s*1\s*\+\s*div\.?\s*2/i.test(name)) return "DIV2";
  return null;
}

export const VERDICT: Record<string, string> = {
  OK: "AC",
  WRONG_ANSWER: "WA",
  TIME_LIMIT_EXCEEDED: "TLE",
  MEMORY_LIMIT_EXCEEDED: "MLE",
  RUNTIME_ERROR: "RE",
  COMPILATION_ERROR: "CE",
};
