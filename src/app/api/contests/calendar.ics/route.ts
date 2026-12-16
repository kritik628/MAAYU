import { connection } from "next/server";
import { db } from "@/lib/db";
import { buildIcs } from "@/lib/ics";

/** Subscribable feed of all upcoming contests (24h + 1h alarms). */
export async function GET() {
  await connection();
  const contests = await db.contest.findMany({ where: { startTime: { gt: new Date(Date.now() - 86400e3) } }, orderBy: { startTime: "asc" } });
  const body = buildIcs(
    contests.map((c) => ({ uid: `contest-${c.id}`, title: c.name, start: c.startTime, durationSec: c.durationSec, url: c.registerUrl ?? c.url })),
  );
  return new Response(body, { headers: { "content-type": "text/calendar; charset=utf-8" } });
}
