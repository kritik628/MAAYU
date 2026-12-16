/**
 * Daily plan — deterministic time-boxing. Given the check-in and the queues
 * (carry-over, due revisions, upsolves, next A2Z problems, the roadmap's CS and
 * BarberBook work, today's contests) it returns a checklist that fits the minutes
 * you said you have. Pure: no DB, no clock, no LLM.
 */
import { NEW_MIN, REVISION_MIN, WEAK_FACTOR, type Level } from "./roadmap";

export type Energy = "LOW" | "OK" | "HIGH";
export type Kind = "DSA_NEW" | "DSA_REVISION" | "UPSOLVE" | "CS" | "PROJECT" | "CONTEST" | "PREP";

export interface Candidate {
  kind: Kind;
  title: string;
  url: string | null;
  minutes: number;
  detail?: string;
  problemId?: number;
  upsolveId?: number;
  contestId?: number;
  taskId?: number;
  milestoneId?: number;
  resourceId?: number;
  topic?: string;
  /** set when this candidate is an unfinished item carried from an earlier plan */
  carriedFromId?: number;
  carryCount?: number;
}

export interface NewProblem {
  problemId: number;
  title: string;
  url: string | null;
  level: Level;
  step: string;
  weak: boolean;
}

export interface DailyInput {
  hours: number;
  energy: Energy;
  skipContest: boolean;
  sprint: boolean; // revision sprint active
  contests: { contestId: number; name: string; url: string; minutes: number; startLabel: string }[];
  carry: Candidate[];
  dueRevisions: { problemId: number; title: string; step: string }[];
  sprintQueue: { problemId: number; title: string; step: string }[]; // solved, never revised (sprint only)
  upsolves: { upsolveId: number; title: string; url: string; editorialUrl: string | null; topics: string[] }[];
  newProblems: NewProblem[]; // candidates in sheet order (weak steps already weighted by the caller)
  cs: Candidate | null; // next CS session from the roadmap's current week
  project: Candidate | null; // next BarberBook task
  /** interview prep: open follow-ups from mock scorecards, oldest first */
  prep?: Candidate[];
}

export interface PlannedEntry extends Candidate {
  section: "MAIN" | "MVD";
}

export interface DailyPlanOut {
  mode: "NORMAL" | "BAD_DAY" | "CONTEST";
  budget: number;
  total: number;
  items: PlannedEntry[];
  notes: string[];
  /** carried items that did not fit today (they stay in their queues) */
  deferred: Candidate[];
}

export const UPSOLVE_MIN = 40;
const MAX_UPSOLVES = 2;
const MIN_BLOCK = 20; // don't schedule CS/project blocks shorter than this

const revisionUrl = (problemId: number) => `/revise?id=${problemId}`;
export const newCost = (p: Pick<NewProblem, "level" | "weak">) => Math.round(NEW_MIN[p.level] * (p.weak ? WEAK_FACTOR : 1));

function revisionItem(r: { problemId: number; title: string; step: string }, due: boolean): Candidate {
  return {
    kind: "DSA_REVISION",
    title: r.title,
    url: revisionUrl(r.problemId),
    minutes: REVISION_MIN,
    detail: `${due ? "Due review" : "Revision sprint"} · ${r.step}: approach from memory first, then code`,
    problemId: r.problemId,
    topic: r.step,
  };
}

function newItem(p: NewProblem): Candidate {
  return {
    kind: "DSA_NEW",
    title: p.title,
    url: p.url,
    minutes: newCost(p),
    detail: `${p.level} · ${p.step}${p.weak ? " · weak area: take your time, note the pattern" : ""}`,
    problemId: p.problemId,
    topic: p.step,
  };
}

export function buildDailyPlan(input: DailyInput): DailyPlanOut {
  const budget = Math.max(0, Math.round(input.hours * 60));
  const notes: string[] = [];
  const items: PlannedEntry[] = [];
  const used = new Set<string>(); // de-dupe by problem/upsolve/task
  const keyOf = (c: Candidate) =>
    c.problemId ? `p${c.problemId}` : c.upsolveId ? `u${c.upsolveId}` : c.taskId ? `t${c.taskId}` : c.contestId ? `c${c.contestId}` : `${c.kind}:${c.topic ?? c.title}`;
  const add = (c: Candidate, section: PlannedEntry["section"] = "MAIN") => {
    const k = keyOf(c);
    if (used.has(k)) return false;
    used.add(k);
    items.push({ ...c, section });
    return true;
  };
  const stale = input.carry.filter((c) => (c.carryCount ?? 0) >= 2);
  for (const c of stale)
    notes.push(
      `"${c.title}" has been carried ${c.carryCount} days. ${
        c.kind === "PROJECT" ? "Split it: do just the first 30 minutes today." : c.kind.startsWith("DSA") || c.kind === "UPSOLVE" ? "If you're stuck, read the editorial approach (not code), then write it yourself." : "Do it first today or drop it."
      }`,
    );

  // ── Bad day: minimum viable day, so the streak survives ──
  if (input.hours < 1 || input.energy === "LOW") {
    const dsa =
      input.carry.find((c) => c.kind === "DSA_REVISION" || c.kind === "DSA_NEW") ??
      (input.dueRevisions[0] ? revisionItem(input.dueRevisions[0], true) : null) ??
      (input.sprint && input.sprintQueue[0] ? revisionItem(input.sprintQueue[0], false) : null) ??
      (() => {
        const easiest = [...input.newProblems].sort((a, b) => NEW_MIN[a.level] - NEW_MIN[b.level])[0];
        return easiest ? newItem(easiest) : null;
      })();
    if (dsa) add({ ...dsa, minutes: Math.min(dsa.minutes, 30) }, "MVD");
    const reviseStep = dsa?.topic ?? input.dueRevisions[0]?.step ?? "your last topic";
    add({ kind: "DSA_REVISION", title: `15-min revision: re-read your approaches for ${reviseStep}`, url: "/revise", minutes: 15, topic: `review:${reviseStep}` }, "MVD");
    for (const c of input.contests) {
      if (input.skipContest) continue;
      add({ kind: "CONTEST", title: c.name, url: c.url, minutes: c.minutes, contestId: c.contestId, detail: `${c.startLabel} · optional today: if you skip, do it as a virtual contest later` }, "MAIN");
    }
    const total = items.filter((i) => i.section === "MVD").reduce((a, i) => a + i.minutes, 0);
    notes.unshift(
      input.energy === "LOW"
        ? `Low-energy day: minimum viable day (~${total} min). Just these two, then stop guilt-free. The streak survives.`
        : `Less than an hour today: minimum viable day (~${total} min). Do these two and the streak survives.`,
    );
    const deferred = input.carry.filter((c) => !used.has(keyOf(c)));
    if (deferred.length) notes.push(`${deferred.length} unfinished item${deferred.length > 1 ? "s" : ""} from before wait for tomorrow.`);
    return { mode: "BAD_DAY", budget, total, items, notes, deferred };
  }

  // ── Contest first: it has a fixed time ──
  let remaining = budget;
  let mode: DailyPlanOut["mode"] = "NORMAL";
  for (const c of input.contests) {
    if (input.skipContest) {
      notes.push(`You can't do ${c.name} live. It's marked "virtual later": do it in the next free 90 minutes.`);
      continue;
    }
    if (c.minutes > remaining) {
      notes.push(`${c.name} needs ${c.minutes} min but you have ${remaining}. Do it virtually later this week.`);
      continue;
    }
    add({ kind: "CONTEST", title: c.name, url: c.url, minutes: c.minutes, contestId: c.contestId, detail: `${c.startLabel} · register before it starts` });
    remaining -= c.minutes;
    mode = "CONTEST";
  }
  if (mode === "CONTEST") notes.push("Contest day: the rest of the plan is lighter so you're fresh for it.");

  // ── Split the rest: DSA / project / CS ──
  const contestDay = mode === "CONTEST";
  const shares = remaining < 90 || contestDay ? { dsa: 1, project: 0, cs: 0 } : input.sprint ? { dsa: 0.65, project: 0.2, cs: 0.15 } : { dsa: 0.55, project: 0.25, cs: 0.2 };
  const projectC = input.carry.find((c) => c.kind === "PROJECT") ?? input.project;
  const csC = input.carry.find((c) => c.kind === "CS") ?? input.cs;
  let projBudget = projectC ? Math.round(remaining * shares.project) : 0;
  let csBudget = csC ? Math.round(remaining * shares.cs) : 0;
  if (projBudget < MIN_BLOCK) projBudget = 0;
  if (csBudget < MIN_BLOCK) csBudget = 0;
  let dsaBudget = remaining - projBudget - csBudget;
  const slack = (b: number) => b + Math.min(15, Math.round(b * 0.1)); // allow a small overflow for one item

  const tryDsa = (c: Candidate) => {
    if (c.minutes > slack(dsaBudget)) return false;
    if (!add(c)) return false;
    dsaBudget -= c.minutes;
    return true;
  };

  // 1. Upsolves (yesterday's contest) — max 2
  let ups = 0;
  for (const u of input.carry.filter((c) => c.kind === "UPSOLVE")) if (ups < MAX_UPSOLVES && tryDsa(u)) ups++;
  for (const u of input.upsolves) {
    if (ups >= MAX_UPSOLVES) break;
    if (
      tryDsa({
        kind: "UPSOLVE",
        title: u.title,
        url: u.url,
        minutes: UPSOLVE_MIN,
        upsolveId: u.upsolveId,
        detail: `Upsolve · ${u.topics.slice(0, 3).join(", ") || "contest problem"}${u.editorialUrl ? " · editorial only after 25 min stuck" : ""}`,
        topic: u.topics[0],
      })
    )
      ups++;
  }
  const upsLeft = input.upsolves.length - ups;
  if (upsLeft > 0) notes.push(`${upsLeft} more upsolve${upsLeft > 1 ? "s" : ""} queued for the coming days.`);

  // 2. Carried DSA items
  for (const c of input.carry.filter((c) => c.kind === "DSA_NEW" || c.kind === "DSA_REVISION")) tryDsa(c);

  // 3. Revisions: everything due (cap 60% of DSA in the sprint, 40% otherwise), at least one if any due
  const revCap = Math.round(dsaBudget * (input.sprint ? 0.6 : 0.4));
  let revUsed = 0;
  const revisions = [...input.dueRevisions.map((r) => revisionItem(r, true)), ...(input.sprint ? input.sprintQueue.map((r) => revisionItem(r, false)) : [])];
  for (const r of revisions) {
    if (revUsed > 0 && revUsed + r.minutes > revCap) break;
    if (tryDsa(r)) revUsed += r.minutes;
  }
  const dueLeft = input.dueRevisions.filter((r) => !used.has(`p${r.problemId}`)).length;
  if (dueLeft > 0) notes.push(`${dueLeft} due review${dueLeft > 1 ? "s" : ""} didn't fit; they stay due and come first tomorrow.`);

  // 3b. Interview prep: one mock follow-up a day (carried one first), not on contest days
  if (!contestDay) {
    const prep = input.carry.find((c) => c.kind === "PREP") ?? input.prep?.[0];
    if (prep && dsaBudget - prep.minutes >= NEW_MIN.Medium) tryDsa(prep);
    else if (prep) notes.push("Mock follow-up didn't fit today; it stays first in line.");
  }

  // 4. New A2Z problems in sheet order; Hard only on high-energy days
  let newCount = 0;
  for (const p of input.newProblems) {
    if (dsaBudget < NEW_MIN.Easy) break;
    if (p.level === "Hard" && input.energy !== "HIGH") continue;
    if (tryDsa(newItem(p))) newCount++;
    if (newCount >= 6) break;
  }

  // 5. Project block
  if (projectC && projBudget > 0) {
    const minutes = Math.min(projectC.minutes, projBudget);
    add({
      ...projectC,
      minutes,
      detail: `${projectC.detail ?? ""}${minutes < projectC.minutes ? `${projectC.detail ? " · " : ""}${minutes} of ~${projectC.minutes} min today; it continues tomorrow` : ""}`.trim() || undefined,
    });
    projBudget -= minutes;
  }
  // 6. CS block
  if (csC && csBudget > 0) {
    add({ ...csC, minutes: Math.min(csC.minutes, csBudget) });
  }

  // Leftover time (unfilled project/CS) goes back to DSA new problems
  const total0 = items.reduce((a, i) => a + i.minutes, 0);
  dsaBudget = budget - total0;
  for (const p of input.newProblems) {
    if (dsaBudget < NEW_MIN.Easy) break;
    if (p.level === "Hard" && input.energy !== "HIGH") continue;
    tryDsa(newItem(p));
  }

  const deferred = input.carry.filter((c) => !used.has(keyOf(c)));
  if (deferred.length) notes.push(`${deferred.length} carried item${deferred.length > 1 ? "s" : ""} didn't fit today: ${deferred.map((d) => d.title).slice(0, 3).join(", ")}.`);

  // Order: contest, upsolves, revisions, new, project, CS (hardest thinking first)
  const order: Kind[] = ["CONTEST", "UPSOLVE", "DSA_REVISION", "PREP", "DSA_NEW", "PROJECT", "CS"];
  items.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const total = items.reduce((a, i) => a + i.minutes, 0);
  return { mode, budget, total, items, notes, deferred };
}
