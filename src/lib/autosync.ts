/**
 * The scheduled job: sync LeetCode + Codeforces (marks solved A2Z problems, imports and analyzes contests),
 * then on Sunday evening the weekly re-plan + review. Run by Jaanu itself every few hours
 * (src/instrumentation.ts) and by /api/cron/sync for a deployed copy.
 */
import type { PrismaClient } from "@prisma/client";
import { syncAll } from "@/lib/sync";
import { aiEnabled } from "@/lib/ai/senior";
import { istYmd, mondayOf } from "@/lib/planner/service";
import { runWeeklyReview } from "@/lib/mentor/weekly";

export async function scheduledSync(db: PrismaClient, now = new Date()) {
  const report = await syncAll(db);
  return { ok: true, at: report.at, analysis: report.analysis, weekly: await sundayReview(db, now) };
}

/** Sunday evening (IST, from 6 pm): re-plan + Jaanu's weekly review, once per week. */
async function sundayReview(db: PrismaClient, now: Date) {
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  if (ist.getUTCDay() !== 0 || ist.getUTCHours() < 18 || !aiEnabled()) return "skipped";
  const week = mondayOf(istYmd(now));
  if (await db.aiReview.findFirst({ where: { kind: "WEEKLY", refId: week }, select: { id: true } })) return "already done";
  try {
    await runWeeklyReview(db, now);
    return "done";
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}
