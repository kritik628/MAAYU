import type { PrismaClient } from "@prisma/client";
import { generateRoadmap, istYmd, mondayOf } from "@/lib/planner/service";
import { lastAiModel, weeklyReview } from "@/lib/ai/senior";
import { mentorContext } from "./context";

/**
 * Sunday review: re-plan the roadmap first (deterministic, with a diff), then have Senior
 * review the week on top of it. Stored as AiReview kind WEEKLY, one per week (refId = Monday).
 */
export async function runWeeklyReview(db: PrismaClient, now = new Date()) {
  const week = mondayOf(istYmd(now));
  const current = await db.roadmap.findFirst({ where: { active: true }, select: { createdAt: true } });
  // Re-plan unless it already happened in the last 2 days (Sunday check-in re-plans too).
  if (!current || now.getTime() - current.createdAt.getTime() > 2 * 86400e3) await generateRoadmap(db, "Sunday review", now);
  const rm = await db.roadmap.findFirst({ where: { active: true }, select: { version: true, reason: true, diffJson: true } });
  const ctx = { ...(await mentorContext(db, now)), roadmapDiff: rm?.diffJson ? JSON.parse(rm.diffJson) : null, roadmapVersion: rm?.version, roadmapReason: rm?.reason };
  const out = await weeklyReview(ctx);
  await db.aiReview.create({ data: { kind: "WEEKLY", refId: week, model: lastAiModel(), inputJson: JSON.stringify(ctx), outputJson: JSON.stringify(out) } });
  return out;
}
