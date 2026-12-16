/**
 * Runs once when the server starts. Schedules the daily backup while Maayu is running
 * (first check a minute after start, then every 3 hours; one backup per IST day).
 * Set BACKUP=off to disable.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.BACKUP === "off") return;
  const { db } = await import("@/lib/db");
  const { backupNow, todayIst } = await import("@/lib/backup");
  const run = async () => {
    try {
      const r = await backupNow(db, todayIst());
      if (!r.skipped) console.log(`[backup] saved ${r.dir}`);
    } catch (e) {
      console.error(`[backup] failed: ${(e as Error).message}`);
    }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 3 * 3600_000).unref();
}
