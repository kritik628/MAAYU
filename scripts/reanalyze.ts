/** Re-run deterministic analysis on every participated contest (npm run reanalyze). */
import { PrismaClient } from "@prisma/client";
import { analyzeContest } from "../src/lib/contest/run";

const db = new PrismaClient();
(async () => {
  const profile = await db.profile.findUnique({ where: { id: 1 } });
  const cf = profile?.codeforcesHandle || process.env.CODEFORCES_HANDLE || null;
  for (const c of await db.contest.findMany({ where: { participated: true, startTime: { lt: new Date() } } })) {
    try {
      const a = await analyzeContest(db, c.id, { cfHandle: cf, withAi: false });
      console.log(c.name, `${a.solved}/${a.total}`, a.dataGaps);
    } catch (e) {
      console.log(c.name, "failed:", (e as Error).message);
    }
  }
})().finally(() => db.$disconnect());
