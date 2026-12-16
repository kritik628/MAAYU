"use client";

import { useState, useTransition } from "react";
import { reanalyze, setContestFlags, setUpsolveStatus } from "./actions";

export function ContestFlags(p: { id: number; registered: boolean; participated: boolean; virtual: boolean; upcoming?: boolean }) {
  const [s, setS] = useState(p);
  const [, start] = useTransition();
  const toggle = (k: "registered" | "participated" | "virtual") => {
    const v = !s[k];
    setS({ ...s, [k]: v });
    start(() => setContestFlags(p.id, { [k]: v }));
  };
  return (
    <div className="flex w-full flex-wrap gap-3 text-xs text-muted">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={s.registered} onChange={() => toggle("registered")} /> registered
      </label>
      {!p.upcoming && (
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={s.participated} onChange={() => toggle("participated")} /> participated
        </label>
      )}
      <label className="flex items-center gap-1.5" title="Can't make it live? Do it as a virtual contest later — it'll be scheduled.">
        <input type="checkbox" checked={s.virtual} onChange={() => toggle("virtual")} /> can&apos;t make it, do virtual later
      </label>
    </div>
  );
}

export function UpsolveRow({
  u,
}: {
  u: { id: number; title: string; url: string; editorialUrl: string | null; topics: string[]; difficulty: string | null; contest: string; due: string };
}) {
  const [done, setDone] = useState(false);
  const [, start] = useTransition();
  if (done) return null;
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
      <div className="min-w-0 flex-1">
        <a href={u.url} target="_blank" rel="noreferrer" className="hover:underline">
          {u.title}
        </a>
        <span className="ml-2 text-xs text-faint">
          {u.contest} · due {u.due}
          {u.difficulty ? ` · ${u.difficulty}` : ""}
          {u.topics.length ? ` · ${u.topics.slice(0, 3).join(", ")}` : ""}
        </span>
      </div>
      {u.editorialUrl && (
        <a href={u.editorialUrl} target="_blank" rel="noreferrer" className="text-xs text-muted hover:underline">
          editorial
        </a>
      )}
      <button className="text-xs text-accent hover:underline" onClick={() => { setDone(true); start(() => setUpsolveStatus(u.id, "DONE")); }}>
        done
      </button>
      <button className="text-xs text-faint hover:text-bad" onClick={() => { setDone(true); start(() => setUpsolveStatus(u.id, "SKIPPED")); }}>
        skip
      </button>
    </li>
  );
}

export function Reanalyze({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      <button
        className="btn text-xs"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await reanalyze(id);
            setErr("error" in r ? (r.error ?? "failed") : null);
          })
        }
      >
        {pending ? "Analyzing…" : "Re-analyze"}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}
