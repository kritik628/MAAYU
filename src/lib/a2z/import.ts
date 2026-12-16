import type { PrismaClient } from "@prisma/client";
import type { A2ZSheet } from "./parse";
import { canonicalLcSlug } from "../leetcode/aliases";

export interface ImportResult {
  steps: number;
  subSteps: number;
  problems: number;
  lessons: number;
  skippedDuplicates: string[];
  /** A2Z problems in the DB that are no longer on the sheet (kept, not deleted). */
  orphaned: string[];
}

/**
 * Upsert the sheet into the DB. Idempotent; never touches ProblemProgress,
 * so re-importing a newer sheet keeps all your statuses.
 */
export async function importA2Z(db: PrismaClient, sheet: A2ZSheet): Promise<ImportResult> {
  const res: ImportResult = { steps: 0, subSteps: 0, problems: 0, lessons: 0, skippedDuplicates: [], orphaned: [] };
  const seen = new Set<string>();
  let globalOrder = 0;

  for (const [si, s] of sheet.steps.entries()) {
    const step = await db.sheetStep.upsert({
      where: { sheet_slug: { sheet: "A2Z", slug: s.slug } },
      create: { sheet: "A2Z", slug: s.slug, title: s.title, order: si + 1 },
      update: { title: s.title, order: si + 1 },
    });
    res.steps++;

    for (const [ssi, ss] of s.subSteps.entries()) {
      const sub = await db.sheetSubStep.upsert({
        where: { stepId_slug: { stepId: step.id, slug: ss.slug } },
        create: { stepId: step.id, slug: ss.slug, title: ss.title, order: ssi + 1 },
        update: { title: ss.title, order: ssi + 1 },
      });
      res.subSteps++;

      const ops = [];
      for (const it of ss.items) {
        if (seen.has(it.slug)) {
          res.skippedDuplicates.push(`${s.title} › ${ss.title} › ${it.title}`);
          continue;
        }
        seen.add(it.slug);
        const data = {
          source: "A2Z",
          kind: it.kind === "practice" ? "PRACTICE" : "LESSON",
          externalId: it.externalId,
          title: it.title,
          stepId: step.id,
          subStepId: sub.id,
          order: ++globalOrder,
          difficulty: it.difficulty,
          estMinutes: it.estMinutes,
          isPremium: it.isPremium,
          articleUrl: it.articleUrl,
          videoUrl: it.videoUrl,
          tufUrl: it.tufUrl,
          leetcodeSlug: canonicalLcSlug(it.leetcodeSlug),
          leetcodeUrl: canonicalLcSlug(it.leetcodeSlug) ? `https://leetcode.com/problems/${canonicalLcSlug(it.leetcodeSlug)}/` : null,
          topicTags: JSON.stringify(it.topicTags),
          patternTags: JSON.stringify(it.patternTags),
        };
        ops.push(db.problem.upsert({ where: { slug: it.slug }, create: { slug: it.slug, ...data }, update: data }));
        if (it.kind === "practice") res.problems++;
        else res.lessons++;
      }
      await db.$transaction(ops);
    }
  }

  const existing = await db.problem.findMany({ where: { source: "A2Z" }, select: { slug: true } });
  res.orphaned = existing.map((p) => p.slug).filter((x) => !seen.has(x));
  return res;
}
