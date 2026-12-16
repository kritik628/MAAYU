/**
 * npm run db:seed — safe to re-run.
 * Creates the profile/project only if missing (never overwrites your edits),
 * upserts targets, milestones, resources, and the A2Z sheet from data/a2z-sheet.json.
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { profileSeed, targetSeed, projectSeed, milestoneSeed, resourceSeed } from "../data/seed-data";
import { importA2Z } from "../src/lib/a2z/import";
import { ensureMilestoneTasks } from "../src/lib/planner/service";
import type { A2ZSheet } from "../src/lib/a2z/parse";

const db = new PrismaClient();

async function main() {
  // Profile: create once.
  if (!(await db.profile.findUnique({ where: { id: 1 } }))) {
    await db.profile.create({
      data: {
        id: 1,
        ...profileSeed,
        strengths: JSON.stringify(profileSeed.strengths),
        weakTopics: JSON.stringify(profileSeed.weakTopics),
      },
    });
    console.log("profile: created");
  } else console.log("profile: exists, left untouched");

  // Targets: create missing ones only.
  for (const [i, t] of targetSeed.entries()) {
    await db.targetCompany.upsert({
      where: { name: t.name },
      create: { ...t, isPrimary: !!t.isPrimary, sortOrder: i },
      update: {},
    });
  }
  console.log(`targets: ${targetSeed.length}`);

  // Project + milestones + interview questions: create missing only.
  const project = await db.project.upsert({
    where: { name: projectSeed.name },
    create: { ...projectSeed, stack: JSON.stringify(projectSeed.stack) },
    update: {},
  });
  for (const [i, m] of milestoneSeed.entries()) {
    const exists = await db.milestone.findUnique({ where: { projectId_key: { projectId: project.id, key: m.key } } });
    if (exists) continue;
    await db.milestone.create({
      data: {
        projectId: project.id,
        key: m.key,
        title: m.title,
        resumeClaim: m.resumeClaim,
        acceptance: m.acceptance,
        status: m.status ?? "NOT_STARTED",
        sortOrder: i,
        questions: { create: m.questions.map((q) => ({ topic: "BarberBook", question: q, source: "SEED" })) },
      },
    });
  }
  console.log(`milestones: ${milestoneSeed.length}`);

  // Resources: upsert by URL (keeps link-check results).
  for (const r of resourceSeed) {
    await db.resource.upsert({
      where: { url: r.url },
      create: { ...r, origin: "SEED" },
      update: { title: r.title, topic: r.topic, kind: r.kind, description: r.description },
    });
  }
  console.log(`resources: ${resourceSeed.length} (run "npm run links:verify" to check them)`);

  // A2Z sheet from the committed snapshot.
  const sheet = JSON.parse(readFileSync(join(process.cwd(), "data", "a2z-sheet.json"), "utf8")) as A2ZSheet;
  const r = await importA2Z(db, sheet);
  await db.syncLog.create({
    data: { source: "A2Z", ok: true, finishedAt: new Date(), message: `snapshot ${sheet.fetchedAt}`, dataJson: JSON.stringify(r) },
  });
  console.log(`A2Z: ${r.steps} steps, ${r.subSteps} sub-steps, ${r.problems} problems, ${r.lessons} lessons`);
  if (r.skippedDuplicates.length) console.log(`  skipped duplicates: ${r.skippedDuplicates.join("; ")}`);
  if (r.orphaned.length) console.log(`  no longer on sheet (kept): ${r.orphaned.join(", ")}`);

  // Phase 3: BarberBook dev tasks; skim A2Z basics unless you're a beginner (only if never set).
  await ensureMilestoneTasks(db);
  console.log(`BarberBook tasks: ${await db.milestoneTask.count()}`);
  const profile = await db.profile.findUnique({ where: { id: 1 } });
  if (profile && !/beginner/i.test(profile.dsaLevel)) {
    const n = await db.sheetStep.updateMany({ where: { sheet: "A2Z", order: 1, planMode: "NORMAL", title: { contains: "Beginner" } }, data: { planMode: "SKIM" } });
    if (n.count) console.log("A2Z step 1 (Beginner Problems) set to skim: only Medium+ problems get scheduled");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
