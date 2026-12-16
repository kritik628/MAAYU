import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Markdown } from "@/components/Markdown";
import { parseTags } from "@/lib/notebook/queries";
import { fileUrl } from "@/lib/storage";
import { DeleteNote, MarkReviewed } from "../ui";

export const metadata = { title: "Note · Senior" };

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
const STATUS: Record<string, string> = { NOT_STARTED: "not started", SOLVED: "solved", REVISED: "revised", MASTERED: "mastered" };

export default function NotePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const note = await db.note.findUnique({
    where: { id },
    include: { problems: { include: { progress: true, step: { select: { title: true } } } }, images: { orderBy: { id: "asc" } } },
  });
  if (!note) notFound();
  const tags = parseTags(note.tags);
  // Pictures already placed in the text are not repeated in the gallery.
  const loose = note.images.filter((i) => !note.bodyMd.includes(fileUrl(i.storageKey)));

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <Link href={`/notebook?topic=${encodeURIComponent(note.topic)}`} className="text-xs text-faint hover:text-ink">
          ← {note.topic}
        </Link>
        <h1 className="font-serif text-3xl leading-tight">{note.title}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
          {tags.map((t) => (
            <Link key={t} href={`/notebook?q=%23${encodeURIComponent(t)}`} className="text-muted hover:text-ink">
              #{t}
            </Link>
          ))}
          <span>edited {fmt(note.updatedAt)}</span>
          <span>{note.lastReviewedAt ? `re-read ${note.reviewCount}× · last ${fmt(note.lastReviewedAt)}` : "never re-read"}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href={`/notebook/${note.id}/edit`} className="btn text-sm">
            Edit
          </Link>
          <MarkReviewed noteId={note.id} />
          <span className="flex-1" />
          <DeleteNote noteId={note.id} title={note.title} />
        </div>
      </header>

      {note.bodyMd.trim() ? <Markdown>{note.bodyMd}</Markdown> : <p className="text-muted">Empty note.</p>}

      {loose.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Pictures</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {loose.map((im) => (
              <li key={im.id}>
                <a href={fileUrl(im.storageKey)} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- user upload */}
                  <img src={fileUrl(im.storageKey)} alt={im.caption ?? ""} loading="lazy" className="w-full rounded-xl border border-line" />
                </a>
                {im.caption && <p className="mt-1 text-xs text-muted">{im.caption}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Linked problems</h2>
        {note.problems.length ? (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {note.problems.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2">
                <a href={p.leetcodeUrl ?? p.tufUrl ?? "#"} target="_blank" rel="noreferrer" className="flex-1 hover:underline">
                  {p.title}
                </a>
                <span className="text-xs text-faint">{[p.lcDifficulty, p.step?.title, STATUS[p.progress?.status ?? "NOT_STARTED"]].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            None yet.{" "}
            <Link href={`/notebook/${note.id}/edit`} className="underline">
              Link the problems this pattern solves
            </Link>
            .
          </p>
        )}
      </section>
    </article>
  );
}
