/** npm run backup: make today's backup now (replaces today's if it exists). */
import { PrismaClient } from "@prisma/client";
import { backupNow, todayIst } from "../src/lib/backup";

const db = new PrismaClient();
backupNow(db, todayIst(), { force: true })
  .then((r) => console.log(`Backup saved: ${r.dir}`))
  .catch((e) => {
    console.error(`Backup failed: ${(e as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
