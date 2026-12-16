import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { allTopics, listNotes, notesForToday, type NoteListItem } from "@/lib/notebook/queries";
import { MarkReviewed } from "./ui";

export const metadata = { title: "Notebook · Senior" };

type SP = Promise<{ q?: string; topic?: string }>;

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d);

export default function NotebookPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">Notebook</h1>
          <p className="text-sm text-muted">One note per algorithm or pattern: when to use it, the template, pitfalls, and the problems it solves.</p>
        </div>
        <Link href="/notebook/new" className="btn btn-accent">
          New note
        </Link>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 200);
  const topic = sp.topic ?? "";
  const [topics, notes, today, total] = await Promise.all([allTopics(db), listNotes(db, { q, topic: topic || undefined }), notesForToday(db), db.note.count()]);
  const searching = q.trim().length > 0 || topic.length > 0;
  const allTags = [...new Set(notes.flatMap((n) => n.tags))].sort().slice(0, 30);

  return (
    <>
      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder='Search notes: words, "phrases", #tags' className="field min-w-0 flex-1" aria-label="Search notes" />
        <select name="topic" defaultValue={topic} className="field w-auto" aria-label="Topic">
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className="btn">Search</button>
        {searching && (
          <Link href="/notebook" className="self-center text-sm text-muted hover:text-ink">
            clear
          </Link>
        )}
      </form>

      {!searching && <Revise today={today} />}

      {total === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          <p>No notes yet. Start with the pattern you&apos;re revising this week: write the template from memory, then fix it against your accepted code.</p>
          <p className="mt-2">
            Tip: on the{" "}
            <Link href="/dsa" className="text-ink underline">
              DSA sheet
            </Link>
            , every problem has a <span className="text-ink">+ note</span> link that starts a note already linked to it.
          </p>
        </section>
      ) : searching ? (
        <section className="space-y-2">
          <h2 className="text-xs font-medium tracking-wide text-faint uppercase">
            {notes.length} result{notes.length === 1 ? "" : "s"}
          </h2>
          {notes.length === 0 ? <p className="text-sm text-muted">Nothing matches. Every word has to appear somewhere in the note (title, tags, topic, text or linked problems).</p> : <NoteList notes={notes} showExcerpt />}
        </section>
      ) : (
        <section className="space-y-5">
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {allTags.map((t) => (
                <Link key={t} href={`/notebook?q=%23${encodeURIComponent(t)}`} className="rounded-md border border-line px-2 py-0.5 text-muted hover:text-ink">
                  #{t}
                </Link>
              ))}
            </div>
          )}
          {topics
            .filter((t) => notes.some((n) => n.topic === t))
            .concat([...new Set(notes.map((n) => n.topic))].filter((t) => !topics.includes(t)))
            .map((t) => (
              <div key={t}>
                <h2 className="mb-1.5 text-xs font-medium tracking-wide text-faint uppercase">{t}</h2>
                <NoteList notes={notes.filter((n) => n.topic === t)} />
              </div>
            ))}
        </section>
      )}
    </>
  );
}

function Revise({ today }: { today: Awaited<ReturnType<typeof notesForToday>> }) {
  if (!today.hasPlan && today.notes.length === 0) return null;
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Revise</h2>
      <p className="mt-1 text-sm text-muted">
        {today.hasPlan
          ? today.topics.length
            ? `Today's plan touches ${today.topics.join(", ")}. Re-read these before you start; the least recently read come first.`
            : "Today's plan has no topics with notes."
          : "No plan today yet. These notes haven't been re-read in 2+ weeks."}
      </p>
      {today.notes.length > 0 ? (
        <ul className="mt-3 divide-y divide-line">
          {today.notes.map((n) => (
            <li key={n.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
              <Link href={`/notebook/${n.id}`} className="flex-1 hover:underline">
                {n.title}
              </Link>
              <span className="text-xs text-faint">{n.lastReviewedAt ? `read ${fmt(n.lastReviewedAt)}` : "never re-read"}</span>
              <MarkReviewed noteId={n.id} compact />
            </li>
          ))}
        </ul>
      ) : (
        today.hasPlan &&
        today.topics.length > 0 && (
          <p className="mt-2 text-sm">
            No notes for these yet.{" "}
            <Link href={`/notebook/new?topic=${encodeURIComponent(today.topics[0])}`} className="text-accent underline">
              Write one for {today.topics[0]}
            </Link>
            .
          </p>
        )
      )}
    </section>
  );
}

function NoteList({ notes, showExcerpt }: { notes: NoteListItem[]; showExcerpt?: boolean }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {notes.map((n) => (
        <li key={n.id}>
          <Link href={`/notebook/${n.id}`} className="block px-4 py-3 hover:bg-surface-2">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="flex-1 font-serif text-lg leading-snug">{n.title}</span>
              {showExcerpt && <span className="text-xs text-faint">{n.topic}</span>}
              <span className="text-xs text-faint">
                {[n.problems.length ? `${n.problems.length} problem${n.problems.length > 1 ? "s" : ""}` : null, n._count.images ? `${n._count.images} pic${n._count.images > 1 ? "s" : ""}` : null, `edited ${fmt(n.updatedAt)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            {n.tags.length > 0 && <div className="mt-0.5 text-xs text-muted">{n.tags.map((t) => `#${t}`).join(" ")}</div>}
            {showExcerpt && n.excerpt && <p className="mt-1 text-sm text-muted">{n.excerpt}</p>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
