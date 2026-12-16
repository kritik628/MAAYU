/** Pure helpers for sync — no I/O, unit-tested. */

import { canonicalLcSlug } from "@/lib/leetcode/aliases";

export function lcVerdict(statusDisplay: string): string {
  const m: Record<string, string> = {
    Accepted: "AC",
    "Wrong Answer": "WA",
    "Time Limit Exceeded": "TLE",
    "Memory Limit Exceeded": "MLE",
    "Runtime Error": "RE",
    "Compile Error": "CE",
    "Output Limit Exceeded": "OLE",
  };
  return m[statusDisplay] ?? statusDisplay.toUpperCase().replace(/\s+/g, "_");
}

export interface SheetProblemRef {
  id: number;
  leetcodeSlug: string | null;
  status: string; // current ProblemProgress status (NOT_STARTED if none)
  solvedAt: Date | null;
}

export interface AutoMark {
  problemId: number;
  solvedAt: Date;
}

/**
 * Which A2Z problems become SOLVED from LeetCode accepted slugs.
 * Only touches problems not already marked — never downgrades or overwrites your own data.
 * `accepted` maps slug → earliest known accept time (null if unknown, e.g. full backfill).
 */
export function matchSolved(problems: SheetProblemRef[], accepted: Map<string, Date | null>, now = new Date()): AutoMark[] {
  const canon = new Map<string, Date | null>();
  for (const [slug, at] of accepted) canon.set(canonicalLcSlug(slug)!, at);
  const out: AutoMark[] = [];
  for (const p of problems) {
    if (!p.leetcodeSlug || p.status !== "NOT_STARTED") continue;
    const slug = canonicalLcSlug(p.leetcodeSlug)!;
    if (!canon.has(slug)) continue;
    out.push({ problemId: p.id, solvedAt: canon.get(slug) ?? now });
  }
  return out;
}

/** LeetCode's calendar keys are unix seconds at UTC midnight. */
export function calendarToDays(calendar: Record<string, number>): { date: string; submissions: number }[] {
  return Object.entries(calendar).map(([ts, n]) => ({ date: new Date(Number(ts) * 1000).toISOString().slice(0, 10), submissions: n }));
}

/** Consecutive days with ≥1 submission ending today or yesterday (so today isn't "broken" yet). */
export function currentStreak(activeDates: Set<string>, today: string): number {
  const d = new Date(`${today}T00:00:00Z`);
  if (!activeDates.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (activeDates.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

/** LeetCode weekly/biweekly schedule fallback (if the GraphQL contest list is unavailable). */
export function lcScheduleFallback(from: Date, days: number, biweeklyAnchorSec: number) {
  const out: { kind: "WEEKLY" | "BIWEEKLY"; start: Date }[] = [];
  const end = from.getTime() + days * 86400000;
  // Weekly: Sunday 08:00 IST = Sunday 02:30 UTC
  const w = new Date(from);
  w.setUTCHours(2, 30, 0, 0);
  while (w.getUTCDay() !== 0 || w.getTime() < from.getTime()) w.setUTCDate(w.getUTCDate() + 1);
  for (; w.getTime() <= end; w.setUTCDate(w.getUTCDate() + 7)) out.push({ kind: "WEEKLY", start: new Date(w) });
  // Biweekly: every 14 days from a known biweekly start (Saturday 20:00 IST)
  const period = 14 * 86400;
  let b = biweeklyAnchorSec;
  const fromSec = from.getTime() / 1000;
  if (b < fromSec) b += Math.ceil((fromSec - b) / period) * period;
  else b -= Math.floor((b - fromSec) / period) * period;
  for (; b * 1000 <= end; b += period) out.push({ kind: "BIWEEKLY", start: new Date(b * 1000) });
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}
