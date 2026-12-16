import type { PrismaClient } from "@prisma/client";
import { syncLeetCode, type LcSyncResult } from "./leetcode";
import { syncCfCalendar, syncCodeforces, type CfSyncResult } from "./codeforces";
import { analyzePending } from "@/lib/contest/run";
import { autoTickToday } from "@/lib/planner/service";

export interface SyncReport {
  at: string;
  leetcode: LcSyncResult | { error: string } | null;
  codeforces: CfSyncResult | { error: string; upcoming?: number } | null;
  analysis: { done: string[]; failed: string[] };
}

async function logged<T>(db: PrismaClient, source: string, fn: () => Promise<T>): Promise<T | { error: string }> {
  const log = await db.syncLog.create({ data: { source } });
  try {
    const result = await fn();
    await db.syncLog.update({ where: { id: log.id }, data: { ok: true, finishedAt: new Date(), dataJson: JSON.stringify(result) } });
    return result;
  } catch (e) {
    const message = (e as Error).message ?? String(e);
    await db.syncLog.update({ where: { id: log.id }, data: { ok: false, finishedAt: new Date(), message } });
    return { error: message };
  }
}

/** Sync everything. Each source fails independently; nothing throws. */
export async function syncAll(db: PrismaClient): Promise<SyncReport> {
  const profile = await db.profile.findUnique({ where: { id: 1 } });
  const lcHandle = profile?.leetcodeHandle || process.env.LEETCODE_HANDLE || null;
  const cfHandle = profile?.codeforcesHandle || process.env.CODEFORCES_HANDLE || null;
  const session = process.env.LEETCODE_SESSION || undefined;

  const [leetcode, codeforces] = await Promise.all([
    lcHandle ? logged(db, "LEETCODE", () => syncLeetCode(db, lcHandle, session)) : Promise.resolve(null),
    cfHandle
      ? logged(db, "CODEFORCES", () => syncCodeforces(db, cfHandle))
      : logged(db, "CODEFORCES", async () => ({ calendarOnly: true, upcoming: await syncCfCalendar(db) })).then((r) =>
          "error" in r ? r : { error: "No Codeforces handle set — calendar only", upcoming: r.upcoming },
        ),
  ]);
  const analysis = await analyzePending(db, cfHandle);
  await autoTickToday(db).catch(() => 0); // plan items solved on LeetCode tick themselves
  return { at: new Date().toISOString(), leetcode, codeforces, analysis };
}
