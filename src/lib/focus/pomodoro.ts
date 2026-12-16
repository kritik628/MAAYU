/** Pomodoro state machine. Pure: time comes in as `now` (ms). */

export type Phase = "WORK" | "SHORT" | "LONG";
export interface Settings {
  work: number; // minutes
  short: number;
  long: number;
  longEvery: number; // a long break after this many work blocks
}
export const PRESETS: Record<string, Settings> = {
  "25/5": { work: 25, short: 5, long: 15, longEvery: 4 },
  "50/10": { work: 50, short: 10, long: 20, longEvery: 3 },
};

export interface TimerState {
  phase: Phase;
  /** work blocks finished so far */
  done: number;
  running: boolean;
  /** when running: the moment the phase ends */
  endsAt: number | null;
  /** when paused: ms left in the phase */
  leftMs: number;
  /** work ms not yet logged to the server */
  unloggedMs: number;
  /** when running a WORK phase: last time work was accounted */
  markAt: number | null;
}

export const phaseMs = (p: Phase, s: Settings) => (p === "WORK" ? s.work : p === "SHORT" ? s.short : s.long) * 60_000;

export function initial(s: Settings): TimerState {
  return { phase: "WORK", done: 0, running: false, endsAt: null, leftMs: phaseMs("WORK", s), unloggedMs: 0, markAt: null };
}

export function remaining(t: TimerState, now: number) {
  return t.running && t.endsAt ? Math.max(0, t.endsAt - now) : t.leftMs;
}

/** Add work time elapsed since the last mark. */
function account(t: TimerState, now: number): TimerState {
  if (!t.running || t.phase !== "WORK" || t.markAt == null) return t;
  const until = Math.min(now, t.endsAt ?? now);
  return { ...t, unloggedMs: t.unloggedMs + Math.max(0, until - t.markAt), markAt: until };
}

export function start(t: TimerState, now: number): TimerState {
  if (t.running) return t;
  return { ...t, running: true, endsAt: now + t.leftMs, markAt: t.phase === "WORK" ? now : null };
}

export function pause(t: TimerState, now: number): TimerState {
  if (!t.running) return t;
  const a = account(t, now);
  return { ...a, running: false, endsAt: null, leftMs: remaining(t, now), markAt: null };
}

export function nextPhase(t: TimerState, s: Settings): { phase: Phase; done: number } {
  if (t.phase !== "WORK") return { phase: "WORK", done: t.done };
  const done = t.done + 1;
  return { phase: done % s.longEvery === 0 ? "LONG" : "SHORT", done };
}

/** Move to the next phase (the current one ended, or the user skipped it). Breaks don't auto-start work. */
export function advance(t: TimerState, s: Settings, now: number): TimerState {
  const a = account(t, now);
  const n = nextPhase(a, s);
  const autoStart = n.phase !== "WORK"; // a break starts by itself; the next focus block waits for you
  return {
    ...a,
    phase: n.phase,
    done: n.done,
    running: autoStart,
    endsAt: autoStart ? now + phaseMs(n.phase, s) : null,
    leftMs: phaseMs(n.phase, s),
    markAt: null,
  };
}

/** If the running phase has ended, advance. Returns whether it did. */
export function tick(t: TimerState, s: Settings, now: number): { state: TimerState; ended: Phase | null } {
  if (t.running && t.endsAt != null && now >= t.endsAt) return { state: advance(t, s, t.endsAt), ended: t.phase };
  return { state: account(t, now), ended: null };
}

export function reset(t: TimerState, s: Settings, now: number): TimerState {
  const a = account(t, now);
  return { ...initial(s), done: a.done, unloggedMs: a.unloggedMs };
}

/** Whole minutes to send to the server; the remainder stays unlogged. */
export function takeMinutes(t: TimerState): { minutes: number; state: TimerState } {
  const minutes = Math.floor(t.unloggedMs / 60_000);
  return { minutes, state: { ...t, unloggedMs: t.unloggedMs - minutes * 60_000 } };
}

export const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
