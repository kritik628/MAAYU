"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Markdown } from "@/components/Markdown";
import { deleteImage, saveNote, searchProblems, setImageCaption, type SaveState } from "./actions";

type LinkedProblem = { id: number; title: string; step: string | null };
type Img = { id: number; url: string; caption: string | null };

export function NoteEditor({
  id,
  topics,
  initial,
}: {
  id: number | null;
  topics: string[];
  initial: { title: string; topic: string; bodyMd: string; tags: string; problems: LinkedProblem[]; images: Img[] };
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveNote.bind(null, id), {});
  const [body, setBody] = useState(initial.bodyMd);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [problems, setProblems] = useState(initial.problems);
  const [dirty, setDirty] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Don't lose a half-written note by navigating away.
  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, pending]);

  const insertAtCursor = (text: string) => {
    const el = areaRef.current;
    const at = el ? el.selectionStart : body.length;
    const next = body.slice(0, at) + text + body.slice(el ? el.selectionEnd : at);
    setBody(next);
    setDirty(true);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.selectionStart = el.selectionEnd = at + text.length;
    });
  };

  return (
    <form
      ref={formRef}
      action={action}
      onChange={() => setDirty(true)}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          formRef.current?.requestSubmit();
        }
      }}
      className="space-y-4"
    >
      <input name="title" defaultValue={initial.title} placeholder="Pattern / algorithm name, e.g. Binary search on answer" className="field font-serif text-xl" required maxLength={160} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-xs text-faint">Topic</span>
          <select name="topic" defaultValue={initial.topic} className="field mt-1" required>
            <option value="">Pick a topic…</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            {initial.topic && !topics.includes(initial.topic) && <option value={initial.topic}>{initial.topic}</option>}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-xs text-faint">Tags (comma or space separated)</span>
          <input name="tags" defaultValue={initial.tags} placeholder="template, lower-bound, monotonic" className="field mt-1" />
        </label>
      </div>

      <div>
        <div className="mb-1 flex items-center gap-1 text-xs">
          {(["write", "preview"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-md px-2.5 py-1 ${tab === t ? "bg-surface-2 text-ink" : "text-muted hover:text-ink"}`}>
              {t}
            </button>
          ))}
          <span className="ml-auto text-faint">Markdown · ```cpp for code · Ctrl+S saves</span>
        </div>
        <textarea
          ref={areaRef}
          name="bodyMd"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              insertAtCursor("  ");
            }
          }}
          rows={22}
          spellCheck={false}
          className={`field font-mono text-sm leading-relaxed ${tab === "write" ? "" : "hidden"}`}
        />
        {tab === "preview" && (
          <div className="min-h-64 rounded-xl border border-line bg-surface p-4">{body.trim() ? <Markdown>{body}</Markdown> : <p className="text-faint">Nothing to preview yet.</p>}</div>
        )}
      </div>

      <ProblemPicker problems={problems} setProblems={(p) => (setProblems(p), setDirty(true))} />
      <input type="hidden" name="problemIds" value={problems.map((p) => p.id).join(",")} />

      {id ? <Images noteId={id} initial={initial.images} onInsert={insertAtCursor} /> : <p className="text-xs text-faint">Save once to add pictures (handwritten notes, diagrams, whiteboard photos).</p>}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4">
        <button className="btn btn-accent" disabled={pending}>
          {pending ? "Saving…" : "Save note"}
        </button>
        <Link href={id ? `/notebook/${id}` : "/notebook"} className="text-sm text-muted hover:text-ink">
          Cancel
        </Link>
        {dirty && !pending && <span className="text-xs text-faint">unsaved changes</span>}
        {state.error && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}

function ProblemPicker({ problems, setProblems }: { problems: LinkedProblem[]; setProblems: (p: LinkedProblem[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchProblems>>>([]);
  const [, start] = useTransition();
  useEffect(() => {
    const t = setTimeout(() => start(async () => setResults(q.trim().length >= 2 ? await searchProblems(q) : [])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-2 text-sm">
      <span className="text-xs text-faint">Linked problems</span>
      {problems.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {problems.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-xs">
              {p.title}
              <button type="button" aria-label={`Unlink ${p.title}`} className="text-faint hover:text-bad" onClick={() => setProblems(problems.filter((x) => x.id !== p.id))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a problem to link (e.g. koko bananas)" className="field py-1.5 text-sm" onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        {results.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-line bg-surface shadow-lg">
            {results
              .filter((r) => !problems.some((p) => p.id === r.id))
              .map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="flex w-full items-baseline gap-2 px-3 py-2 text-left hover:bg-surface-2"
                    onClick={() => {
                      setProblems([...problems, { id: r.id, title: r.title, step: r.step }]);
                      setQ("");
                      setResults([]);
                    }}
                  >
                    <span className="flex-1">{r.title}</span>
                    <span className="text-xs text-faint">{[r.level, r.step].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Images({ noteId, initial, onInsert }: { noteId: number; initial: Img[]; onInsert: (md: string) => void }) {
  const [imgs, setImgs] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setErr(null);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append("image", f);
      const res = await fetch(`/api/notes/${noteId}/images`, { method: "POST", body: fd });
      const out = (await res.json().catch(() => ({ error: `Upload failed (${res.status})` }))) as Partial<Img> & { error?: string };
      if (!res.ok || !out.id || !out.url) {
        setErr(out.error ?? `Upload failed (${res.status})`);
        continue;
      }
      setImgs((xs) => [...xs, { id: out.id!, url: out.url!, caption: null }]);
      onInsert(`\n![${f.name.replace(/\.[a-z]+$/i, "")}](${out.url})\n`);
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-faint">Pictures</span>
        <label className="btn cursor-pointer text-xs">
          {busy ? "Uploading…" : "Add picture"}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" capture="environment" multiple className="sr-only" onChange={(e) => upload(e.target.files)} disabled={busy} />
        </label>
        <span className="text-xs text-faint">PNG/JPEG/WebP/GIF, up to 8 MB. Inserted into the note where your cursor is.</span>
      </div>
      {err && <p className="text-xs text-bad">{err}</p>}
      {imgs.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {imgs.map((im) => (
            <li key={im.id} className="space-y-1 rounded-lg border border-line p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- user upload */}
              <img src={im.url} alt={im.caption ?? ""} className="aspect-square w-full rounded-md object-cover" />
              <input
                defaultValue={im.caption ?? ""}
                placeholder="caption"
                className="field py-0.5 text-xs"
                onBlur={(e) => e.target.value !== (im.caption ?? "") && start(() => setImageCaption(im.id, e.target.value))}
              />
              <div className="flex justify-between text-xs">
                <button type="button" className="text-muted hover:text-ink" onClick={() => onInsert(`\n![${im.caption ?? "image"}](${im.url})\n`)}>
                  insert
                </button>
                <button
                  type="button"
                  className="text-faint hover:text-bad"
                  onClick={() => {
                    if (!confirm("Delete this picture permanently?")) return;
                    setImgs((xs) => xs.filter((x) => x.id !== im.id));
                    start(() => deleteImage(im.id));
                  }}
                >
                  delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
