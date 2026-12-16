"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { applyItemDone } from "@/lib/planner/service";

const id = z.number().int().positive();

/** Add focused minutes to a plan item (sent after each focus block, on pause, and on done). */
export async function logFocus(itemId: number, minutes: number) {
  const m = z.number().int().min(1).max(120).safeParse(minutes);
  if (!id.safeParse(itemId).success || !m.success) return;
  await db.planItem.updateMany({ where: { id: itemId }, data: { focusMin: { increment: m.data } } });
}

/** Finish the task from focus mode; returns the next open item of the same plan, if any. */
export async function completeFromFocus(itemId: number, lastMinutes: number): Promise<{ nextId: number | null; nextTitle: string | null }> {
  id.parse(itemId);
  if (lastMinutes > 0) await logFocus(itemId, Math.min(120, Math.round(lastMinutes)));
  await applyItemDone(db, itemId, true);
  const item = await db.planItem.findUniqueOrThrow({ where: { id: itemId }, select: { planId: true, order: true } });
  const next = await db.planItem.findFirst({
    where: { planId: item.planId, status: "TODO", id: { not: itemId } },
    orderBy: [{ section: "desc" }, { order: "asc" }],
    select: { id: true, title: true },
  });
  ["/", "/progress", "/dsa", "/revise"].forEach((p) => revalidatePath(p));
  return { nextId: next?.id ?? null, nextTitle: next?.title ?? null };
}
