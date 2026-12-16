/**
 * npm run links:verify — check every resource URL and store the result.
 *   --a2z   also check every A2Z problem link (article, TUF page, LeetCode) and print a report
 */
import { PrismaClient } from "@prisma/client";
import { checkLinks } from "../src/lib/links/check";
import { getQuestions } from "../src/lib/leetcode/client";

const db = new PrismaClient();

async function main() {
  const resources = await db.resource.findMany();
  const results = await checkLinks(resources.map((r) => r.url));
  for (const [i, r] of resources.entries()) {
    const c = results[i];
    await db.resource.update({
      where: { id: r.id },
      data: { linkStatus: c.status, httpStatus: c.httpStatus, checkNote: c.note, lastCheckedAt: new Date() },
    });
    const mark = c.status === "OK" ? "ok  " : c.status === "FLAGGED" ? "FLAG" : "DEAD";
    console.log(`${mark} ${String(c.httpStatus ?? "---").padStart(3)}  ${r.title}  ${c.note ?? ""}`);
  }
  const count = (s: string) => results.filter((r) => r.status === s).length;
  console.log(`\nresources: ${count("OK")} ok, ${count("FLAGGED")} flagged, ${count("DEAD")} dead`);

  if (process.argv.includes("--a2z")) {
    const probs = await db.problem.findMany({
      where: { source: "A2Z" },
      select: { id: true, title: true, articleUrl: true, tufUrl: true, leetcodeSlug: true },
    });

    // LeetCode blocks plain page fetches (403), so verify problem slugs via its GraphQL
    // instead. This also records each problem's real LeetCode difficulty.
    const withLc = probs.filter((p) => p.leetcodeSlug);
    console.log(`\nVerifying ${withLc.length} LeetCode slugs via GraphQL...`);
    try {
      const qs = await getQuestions(withLc.map((p) => p.leetcodeSlug!));
      const missing: string[] = [];
      for (const p of withLc) {
        const q = qs.get(p.leetcodeSlug!);
        if (!q) missing.push(`${p.title} (${p.leetcodeSlug})`);
        else await db.problem.update({ where: { id: p.id }, data: { lcDifficulty: q.difficulty } });
      }
      console.log(`LeetCode: ${withLc.length - missing.length} ok, ${missing.length} not found`);
      for (const m of missing) console.log(`  NOT FOUND ${m}`);
    } catch (e) {
      console.warn(`LeetCode GraphQL unavailable (${(e as Error).message}); skipped.`);
    }

    const urls = [...new Set(probs.flatMap((p) => [p.articleUrl, p.tufUrl]).filter((u): u is string => !!u))];
    console.log(`\nChecking ${urls.length} A2Z links...`);
    const res = await checkLinks(urls, 8);
    const bad = res.filter((r) => r.status !== "OK");
    const byHost = (st: string) =>
      Object.entries(
        res.filter((r) => r.status === st).reduce<Record<string, number>>((a, r) => ((a[new URL(r.url).host] = (a[new URL(r.url).host] ?? 0) + 1), a), {}),
      );
    console.log(`A2Z links: ${res.length - bad.length} ok, ${res.filter((r) => r.status === "FLAGGED").length} flagged, ${res.filter((r) => r.status === "DEAD").length} dead`);
    console.log("flagged by host:", byHost("FLAGGED"));
    for (const b of bad.filter((r) => r.status === "DEAD")) console.log(`DEAD ${b.httpStatus ?? "---"} ${b.url} ${b.note ?? ""}`);
    await db.syncLog.create({
      data: { source: "LINKCHECK", ok: true, finishedAt: new Date(), message: `A2Z: ${bad.length} not ok of ${res.length}`, dataJson: JSON.stringify(bad) },
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
