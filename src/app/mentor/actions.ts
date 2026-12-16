"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";

export async function deleteThread(id: number) {
  await db.chatThread.delete({ where: { id } });
  revalidatePath("/mentor");
}

/** A link Senior cited → a pending resource you approve or reject on /resources. */
export async function proposeResource(url: string, title: string | null, topic: string) {
  const u = z.string().url().max(500).parse(url);
  if (!/^https?:\/\//.test(u)) return { error: "Only web links" };
  const existing = await db.resource.findUnique({ where: { url: u } });
  if (existing) return { ok: true, already: true };
  await db.resource.create({
    data: { url: u, title: (title || new URL(u).hostname).slice(0, 200), topic: z.string().max(20).parse(topic), kind: "ARTICLE", origin: "MENTOR", approved: false },
  });
  revalidatePath("/resources");
  return { ok: true };
}
