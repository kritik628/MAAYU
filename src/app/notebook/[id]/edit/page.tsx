import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { allTopics, parseTags } from "@/lib/notebook/queries";
import { fileUrl } from "@/lib/storage";
import { NoteEditor } from "../../editor";

export const metadata = { title: "Edit note · Senior" };

export default function EditNotePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl">Edit note</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [note, topics] = await Promise.all([
    db.note.findUnique({ where: { id }, include: { problems: { include: { step: { select: { title: true } } } }, images: { orderBy: { id: "asc" } } } }),
    allTopics(db),
  ]);
  if (!note) notFound();
  return (
    <NoteEditor
      id={note.id}
      topics={topics}
      initial={{
        title: note.title,
        topic: note.topic,
        bodyMd: note.bodyMd,
        tags: parseTags(note.tags).join(", "),
        problems: note.problems.map((p) => ({ id: p.id, title: p.title, step: p.step?.title ?? null })),
        images: note.images.map((i) => ({ id: i.id, url: fileUrl(i.storageKey), caption: i.caption })),
      }}
    />
  );
}
