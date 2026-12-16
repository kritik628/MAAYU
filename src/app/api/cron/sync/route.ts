import { connection } from "next/server";
import { db } from "@/lib/db";
import { scheduledSync } from "@/lib/autosync";

/** Scheduled sync (GitHub Actions in .github/workflows/sync.yml, or any cron). Requires `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  return Response.json(await scheduledSync(db));
}
