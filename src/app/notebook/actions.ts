"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { normalizeTags } from "@/lib/notebook/core";
import { getStorage } from "@/lib/storage";

function refresh(id?: number) {
  revalidatePath("/notebook");
  if (id) revalidatePath(`/notebook/${id}`);
  revalidatePath("/dsa");
  revalidatePath("/");
}

const noteSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  topic: z.string().trim().min(1, "Pick a topic").max(80),
  bodyMd: z.string().max(200_000, "Note is too long (200k characters max)"),
  tags: z.string().max(400).default(""),
  problemIds: z.string().max(2000).default(""),
});

export type SaveState = { error?: string };

export async function saveNote(id: number | null, _: SaveState, form: FormData): Promise<SaveState> {
  const p = noteSchema.safeParse({
    title: form.get("title"),
    topic: form.get("topic"),
    bodyMd: form.get("bodyMd") ?? "",
    tags: form.get("tags") ?? "",
    problemIds: form.get("problemIds") ?? "",
  });
  if (!p.success) return { error: p.error.issues.map((i) => i.message).join("; ") };
  const ids = [...new Set(p.data.problemIds.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 50);
  const existing = ids.length ? (await db.problem.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((x) => x.id) : [];
  const data = { title: p.data.title, topic: p.data.topic, bodyMd: p.data.bodyMd, tags: JSON.stringify(normalizeTags(p.data.tags)) };
  let noteId: number;
  if (id) {
    await db.note.update({ where: { id }, data: { ...data, problems: { set: existing.map((x) => ({ id: x })) } } });
    noteId = id;
  } else {
    noteId = (await db.note.create({ data: { ...data, problems: { connect: existing.map((x) => ({ id: x })) } } })).id;
  }
  refresh(noteId);
  redirect(`/notebook/${noteId}`);
}

/** Permanent: removes the note and its images (the UI asks for confirmation first). */
export async function deleteNote(id: number) {
  const imgs = await db.noteImage.findMany({ where: { noteId: id } });
  await db.note.delete({ where: { id } });
  const storage = getStorage();
  await Promise.all(imgs.map((i) => storage.delete(i.storageKey)));
  refresh();
  redirect("/notebook");
}

export async function deleteImage(imageId: number) {
  const img = await db.noteImage.delete({ where: { id: imageId } });
  await getStorage().delete(img.storageKey);
  refresh(img.noteId);
}

export async function setImageCaption(imageId: number, caption: string) {
  const c = z.string().trim().max(200).parse(caption);
  const img = await db.noteImage.update({ where: { id: imageId }, data: { caption: c || null } });
  refresh(img.noteId);
}

export async function markReviewed(noteId: number) {
  await db.note.update({ where: { id: noteId }, data: { lastReviewedAt: new Date(), reviewCount: { increment: 1 } } });
  refresh(noteId);
}

/** For the "linked problems" picker. */
export async function searchProblems(q: string) {
  const s = z.string().trim().max(100).parse(q);
  if (s.length < 2) return [];
  const rows = await db.problem.findMany({
    where: { title: { contains: s }, kind: "PRACTICE" },
    take: 12,
    orderBy: [{ source: "asc" }, { id: "asc" }],
    select: { id: true, title: true, source: true, lcDifficulty: true, step: { select: { title: true } } },
  });
  return rows.map((r) => ({ id: r.id, title: r.title, step: r.step?.title ?? (r.source === "A2Z" ? null : "extra"), level: r.lcDifficulty }));
}
