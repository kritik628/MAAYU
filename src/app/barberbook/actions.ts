"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { finishTask } from "@/lib/planner/service";

function refresh() {
  for (const p of ["/barberbook", "/", "/profile", "/progress", "/roadmap"]) revalidatePath(p);
}

export async function toggleTask(taskId: number, done: boolean) {
  await finishTask(db, taskId, done);
  refresh();
}

const taskSchema = z.object({ title: z.string().trim().min(3).max(200), minutes: z.coerce.number().int().min(15).max(240) });
export async function addTask(milestoneId: number, _: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const p = taskSchema.safeParse({ title: form.get("title"), minutes: form.get("minutes") });
  if (!p.success) return { error: p.error.issues.map((i) => i.message).join("; ") };
  const max = await db.milestoneTask.aggregate({ where: { milestoneId }, _max: { order: true } });
  await db.milestoneTask.create({
    data: { milestoneId, key: `custom-${Date.now().toString(36)}`, order: (max._max.order ?? 0) + 1, title: p.data.title, estMinutes: p.data.minutes },
  });
  const m = await db.milestone.findUniqueOrThrow({ where: { id: milestoneId } });
  if (m.status === "DONE") await db.milestone.update({ where: { id: milestoneId }, data: { status: "IN_PROGRESS" } });
  refresh();
  return { ok: true };
}

const url = z.string().trim().url().max(500);
const evidenceSchema = z.object({ commit: url, evidence: url, note: z.string().trim().max(2000).optional() });

/** "Verified" needs a commit/PR link AND an evidence link (test output, load-test result, latency numbers). */
export async function verifyMilestone(milestoneId: number, _: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const p = evidenceSchema.safeParse({ commit: form.get("commit"), evidence: form.get("evidence"), note: form.get("note") || undefined });
  if (!p.success) return { error: "Both links are required and must be full URLs (https://…)." };
  await db.milestone.update({
    where: { id: milestoneId },
    data: { evidenceCommit: p.data.commit, evidenceUrl: p.data.evidence, evidenceNote: p.data.note ?? null, status: "VERIFIED", verifiedAt: new Date() },
  });
  refresh();
  return { ok: true };
}

export async function unverifyMilestone(milestoneId: number) {
  const m = await db.milestone.findUniqueOrThrow({ where: { id: milestoneId }, include: { tasks: true } });
  await db.milestone.update({
    where: { id: milestoneId },
    data: { status: m.tasks.length && m.tasks.every((t) => t.done) ? "DONE" : m.tasks.some((t) => t.done) ? "IN_PROGRESS" : "NOT_STARTED", verifiedAt: null },
  });
  refresh();
}
