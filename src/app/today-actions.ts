"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { applyItemDone, finishTask, planToday, yesterdaySummary, istYmd } from "@/lib/planner/service";
import { lastAiModel, AiUnavailableError, aiEnabled, planNote } from "@/lib/ai/senior";

function refresh() {
  for (const p of ["/", "/dsa", "/revise", "/contests", "/progress", "/roadmap", "/barberbook"]) revalidatePath(p);
}

const checkInSchema = z.object({
  didYesterday: z.string().max(4000).optional(),
  hours: z.coerce.number().min(0).max(16),
  energy: z.enum(["LOW", "OK", "HIGH"]),
  blockers: z.string().max(500).optional(),
  skipContest: z.literal("on").optional(),
});

export async function submitCheckIn(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const parsed = checkInSchema.safeParse({
    didYesterday: form.get("didYesterday") || undefined,
    hours: form.get("hours"),
    energy: form.get("energy"),
    blockers: form.get("blockers") || undefined,
    skipContest: form.get("skipContest") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const v = parsed.data;
  try {
    await planToday(db, { didYesterday: v.didYesterday ?? null, hours: v.hours, energy: v.energy, blockers: v.blockers?.trim() || null, skipContest: !!v.skipContest });
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true };
}

export async function setItemDone(id: number, done: boolean) {
  await applyItemDone(db, id, done);
  refresh();
}

export async function skipItem(id: number) {
  await db.planItem.update({ where: { id }, data: { status: "SKIPPED" } });
  refresh();
}

export async function unskipItem(id: number) {
  await db.planItem.update({ where: { id }, data: { status: "TODO" } });
  refresh();
}

/** BarberBook: today's session is done AND the task itself is finished. */
export async function finishPlanTask(itemId: number) {
  const item = await db.planItem.findUniqueOrThrow({ where: { id: itemId } });
  if (!item.taskId) return;
  await applyItemDone(db, itemId, true);
  const r = await finishTask(db, item.taskId, true);
  refresh();
  return r;
}

/** Claude explains today's plan and reviews yesterday. Stored on the plan. */
export async function requestPlanNote(planId: number): Promise<{ ok: true } | { error: string }> {
  if (!aiEnabled()) return { error: "AI is off: connect Gemini on the Connect AI page (/connect)." };
  const plan = await db.dailyPlan.findUniqueOrThrow({ where: { id: planId }, include: { items: { orderBy: { order: "asc" } }, checkIn: true } });
  const today = istYmd(plan.date);
  const [profile, y] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 }, select: { name: true, primaryGoal: true, weakTopics: true, biggestProblem: true, placementSeasonStart: true } }),
    yesterdaySummary(db, today),
  ]);
  const context = {
    today,
    profile,
    checkIn: plan.checkIn && { didYesterday: plan.checkIn.didYesterday, hours: plan.checkIn.hoursAvailable, energy: plan.checkIn.energy, blockers: plan.checkIn.blockers },
    yesterdayTracked: y.text,
    plan: { mode: plan.mode, summary: plan.summary ? JSON.parse(plan.summary) : null, items: plan.items.map((i) => ({ kind: i.kind, title: i.title, minutes: i.minutes, detail: i.detail, carried: i.carryCount })) },
  };
  try {
    const note = await planNote(context);
    await db.dailyPlan.update({ where: { id: planId }, data: { explanation: JSON.stringify(note) } });
    await db.aiReview.create({ data: { kind: "DAILY", refId: today, model: lastAiModel(), inputJson: JSON.stringify(context), outputJson: JSON.stringify(note) } });
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { error: e.message };
    if (e instanceof Anthropic.AuthenticationError) return { error: "Anthropic rejected the API key (401)." };
    if (e instanceof Anthropic.RateLimitError) return { error: "Rate limited by Anthropic; try again in a minute." };
    if (e instanceof Anthropic.APIError) return { error: `Anthropic API error ${e.status}` };
    return { error: (e as Error).message };
  }
}
