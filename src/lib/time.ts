export const IST = "Asia/Kolkata";

/** Whole days from now until `d` (negative once it has passed). */
export function daysUntil(d: Date, now = new Date()): number {
  return Math.ceil((d.getTime() - now.getTime()) / 86400000);
}

/** YYYY-MM-DD in IST. */
export const istDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(d);

/** Current time in ms (helper so server components don't call Date.now() inline). */
export const nowMs = () => Date.now();
