/** npm run sync — same as the Sync button / cron. */
import { PrismaClient } from "@prisma/client";
import { syncAll } from "../src/lib/sync";

const db = new PrismaClient();
syncAll(db)
  .then((r) => console.log(JSON.stringify(r, (k, v) => (k === "tags" ? `[${v.length} tags]` : v), 2)))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
