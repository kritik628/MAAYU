import { connection } from "next/server";
import { db } from "@/lib/db";
import { syncAll } from "@/lib/sync";
import { aiEnabled } from "@/lib/ai/senior";
import { istYmd, mondayOf } from "@/lib/planner/service";
import { runWeeklyReview } from "@/lib/mentor/weekly";

/** Scheduled sync (GitHub Actions in .github/workflows/sync.yml, or any cron). Requires `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const report = await syncAll(db);
  return Response.json({ ok: true, at: report.at, analysis: report.analysis, weekly: await sundayReview() });
}

/** Sunday evening (IST, from 6 pm): re-plan + Senior's weekly review, once per week. */
async function sundayReview(now = new Date()) {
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
