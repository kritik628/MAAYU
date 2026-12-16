"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { PROBLEM_STATUS, SELF_RATING } from "@/lib/enums";
import { addDays, scheduleAfterStruggle } from "@/lib/srs";

const progressPatch = z.object({
  status: z.enum(PROBLEM_STATUS).optional(),
  selfRating: z.enum(SELF_RATING).nullable().optional(),
  timeTakenMin: z.number().int().min(0).max(1000).nullable().optional(),
  solvedAt: z.string().date().nullable().optional(), // YYYY-MM-DD
});

export type ProgressPatch = z.infer<typeof progressPatch>;

export async function updateProgress(problemId: number, patch: ProgressPatch) {
  const p = progressPatch.parse(patch);
  const existing = await db.problemProgress.findUnique({ where: { problemId } });

  const data: Record<string, unknown> = {};
  if (p.status !== undefined) data.status = p.status;
  if (p.selfRating !== undefined) data.selfRating = p.selfRating;
  if (p.timeTakenMin !== undefined) data.timeTakenMin = p.timeTakenMin;
  if (p.solvedAt !== undefined) data.solvedAt = p.solvedAt ? new Date(`${p.solvedAt}T12:00:00+05:30`) : null;

  // Marking solved for the first time stamps today's date.
  if (p.status && p.status !== "NOT_STARTED" && !existing?.solvedAt && p.solvedAt === undefined) {
    data.solvedAt = new Date();
    data.solvedVia = "MANUAL";
  }

  // Struggled / needed the solution → it comes back in 3 days (unless a review is already sooner).
  if (p.selfRating === "STRUGGLED" || p.selfRating === "NEEDED_SOLUTION") {
    const next = scheduleAfterStruggle();
    const due = addDays(new Date(), next.days);
    if (!existing?.nextReviewAt || existing.nextReviewAt > due) {
      data.srStage = next.srStage;
      data.nextReviewAt = due;
    }
  }

  await db.problemProgress.upsert({
    where: { problemId },
    create: { problemId, ...data },
    update: data,
  });
  revalidatePath("/dsa");
  revalidatePath("/revise");
  revalidatePath("/");
}

const extraSchema = z.object({
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().url(),
  difficulty: z.enum(["Easy", "Medium", "Hard"]).optional(),
  topic: z.string().trim().max(60).optional(),
});

export async function addExtraProblem(_: unknown, form: FormData) {
  const parsed = extraSchema.safeParse({
    title: form.get("title"),
    url: form.get("url"),
    difficulty: form.get("difficulty") || undefined,
    topic: form.get("topic") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const { title, url, difficulty, topic } = parsed.data;
  const lcSlug = url.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? null;
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  await db.problem.create({
    data: {
      source: "EXTRA",
      slug: `extra-${base}-${Date.now().toString(36)}`,
      title,
      lcDifficulty: difficulty,
      leetcodeSlug: lcSlug,
      leetcodeUrl: lcSlug ? url : null,
      otherUrl: lcSlug ? null : url,
      topicTags: JSON.stringify(topic ? [topic] : []),
    },
  });
  revalidatePath("/dsa");
  return { ok: true };
}

export async function deleteExtraProblem(id: number) {
  await db.problem.deleteMany({ where: { id, source: "EXTRA" } });
  revalidatePath("/dsa");
}
