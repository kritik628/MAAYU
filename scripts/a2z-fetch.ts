/**
 * Fetch Striver's A2Z sheet from the live page and write data/a2z-sheet.json.
 *   npm run a2z:fetch            -> fetch live, write snapshot, print summary
 *   npm run a2z:fetch -- --file page.html   -> parse a saved copy instead
 *   npm run a2z:fetch -- --check -> compare live sheet against the committed snapshot, write nothing
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { A2Z_SHEET_URL, parseSheetHtml, summarize, type A2ZSheet } from "../src/lib/a2z/parse";

const SNAPSHOT = join(process.cwd(), "data", "a2z-sheet.json");

async function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--file");
  const check = args.includes("--check");

  let html: string;
  if (fileIdx >= 0) {
    html = readFileSync(args[fileIdx + 1], "utf8");
  } else {
    const res = await fetch(A2Z_SHEET_URL, { headers: { "user-agent": "Mozilla/5.0 (senior-prep-app)" } });
    if (!res.ok) throw new Error(`GET ${A2Z_SHEET_URL} -> HTTP ${res.status}`);
    html = await res.text();
  }

  const sheet = parseSheetHtml(html);
  const sum = summarize(sheet);

  console.log(`\nStriver A2Z — ${A2Z_SHEET_URL}\n`);
  console.log(" #  Step                              Problems  w/ LeetCode  Lessons");
  for (const s of sum.steps) {
    console.log(
      `${String(s.n).padStart(2)}  ${s.title.padEnd(34)}${String(s.practice).padStart(8)}${String(s.withLeetcode).padStart(13)}${String(s.lessons).padStart(9)}`,
    );
  }
  console.log(`\nTotal: ${sum.totalPractice} problems (${sum.totalWithLeetcode} with a LeetCode link), ${sum.totalLessons} lessons`);
  if (sum.duplicateSlugs.length) console.warn(`WARNING duplicate slugs: ${sum.duplicateSlugs.join(", ")}`);

  if (check) {
    if (!existsSync(SNAPSHOT)) throw new Error("No snapshot to compare against");
    const old = JSON.parse(readFileSync(SNAPSHOT, "utf8")) as A2ZSheet;
    const slugs = (s: A2ZSheet) => new Set(s.steps.flatMap((x) => x.subSteps.flatMap((y) => y.items.map((i) => i.slug))));
    const a = slugs(old), b = slugs(sheet);
    const added = [...b].filter((x) => !a.has(x));
    const removed = [...a].filter((x) => !b.has(x));
    console.log(`\nvs snapshot (${old.fetchedAt}): +${added.length} -${removed.length}`);
    if (added.length) console.log("  added:", added.join(", "));
    if (removed.length) console.log("  removed:", removed.join(", "));
    return;
  }

  writeFileSync(SNAPSHOT, JSON.stringify(sheet, null, 1));
  console.log(`\nWrote ${SNAPSHOT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
