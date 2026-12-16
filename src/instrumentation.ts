/**
 * Runs once when Maayu starts, and keeps it working on its own while the laptop is on:
 * - sync LeetCode + Codeforces 2 minutes after start, then every 3 hours (AUTO_SYNC=off to disable);
 * - one backup per IST day, checked every 3 hours (BACKUP=off to disable).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { db } = await import("@/lib/db");
  const every = (firstMs: number, ms: number, job: () => Promise<void>) => {
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        await job();
      } finally {
        busy = false;
      }
    };
    setTimeout(run, firstMs).unref();
    setInterval(run, ms).unref();
  };

  if (process.env.AUTO_SYNC !== "off") {
    const { scheduledSync } = await import("@/lib/autosync");
    every(2 * 60_000, 3 * 3600_000, async () => {
      try {
        const r = await scheduledSync(db);
        console.log(`[sync] done at ${new Date().toISOString()} (weekly review: ${r.weekly})`);
      } catch (e) {
        console.error(`[sync] failed: ${(e as Error).message}`);
      }
    });
  }

  if (process.env.BACKUP !== "off") {
    const { backupNow, todayIst } = await import("@/lib/backup");
    every(60_000, 3 * 3600_000, async () => {
      try {
        const r = await backupNow(db, todayIst());
        if (!r.skipped) console.log(`[backup] saved ${r.dir}`);
      } catch (e) {
        console.error(`[backup] failed: ${(e as Error).message}`);
      }
    });
  }
}
