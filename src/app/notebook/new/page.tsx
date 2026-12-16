import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { noteTemplate } from "@/lib/notebook/core";
import { allTopics } from "@/lib/notebook/queries";
import { NoteEditor } from "../editor";

export const metadata = { title: "New note · Senior" };

type SP = Promise<{ topic?: string; problem?: string }>;

export default function NewNotePage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl">New note</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const topics = await allTopics(db);
  const pid = Number(sp.problem);
  const problem = Number.isInteger(pid) && pid > 0 ? await db.problem.findUnique({ where: { id: pid }, include: { step: { select: { title: true } } } }) : null;
  const topic = sp.topic && sp.topic.length <= 80 ? sp.topic : (problem?.step?.title ?? "");
  return (
    <NoteEditor
      id={null}
      topics={topics}
      initial={{
        title: "",
        topic,
        bodyMd: noteTemplate(problem?.title),
        tags: "",
        problems: problem ? [{ id: problem.id, title: problem.title, step: problem.step?.title ?? null }] : [],
        images: [],
      }}
    />
  );
}
