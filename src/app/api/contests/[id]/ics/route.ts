import { connection } from "next/server";
import { db } from "@/lib/db";
import { buildIcs } from "@/lib/ics";

export async function GET(_req: Request, ctx: RouteContext<"/api/contests/[id]/ics">) {
  await connection();
  const { id } = await ctx.params;
  const c = await db.contest.findUnique({ where: { id: Number(id) } });
  if (!c) return new Response("Not found", { status: 404 });
  const body = buildIcs([{ uid: `contest-${c.id}`, title: c.name, start: c.startTime, durationSec: c.durationSec, url: c.registerUrl ?? c.url }]);
  return new Response(body, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${c.externalId}.ics"` },
  });
}
