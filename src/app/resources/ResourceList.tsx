"use client";

import { useActionState, useState, useTransition } from "react";
import { RESOURCE_KINDS, RESOURCE_TOPICS } from "@/lib/enums";
import { deleteResource, recheckAll, saveResource, setApproved } from "./actions";

export interface ResourceView {
  id: number;
  title: string;
  url: string;
  topic: string;
  kind: string;
  description: string | null;
  origin: string;
  approved: boolean;
  linkStatus: string;
  httpStatus: number | null;
  checkNote: string | null;
  lastCheckedAt: string | null;
}

const badge: Record<string, string> = {
  OK: "text-accent",
  FLAGGED: "text-warn",
  DEAD: "text-bad",
  UNCHECKED: "text-faint",
};
const badgeText: Record<string, string> = { OK: "ok", FLAGGED: "check by hand", DEAD: "dead", UNCHECKED: "unchecked" };

export function ResourceList({ rows }: { rows: ResourceView[] }) {
  const [topic, setTopic] = useState("ALL");
  const [adding, setAdding] = useState(false);
  const [checking, startCheck] = useTransition();

  const pending = rows.filter((r) => !r.approved);
  const approved = rows.filter((r) => r.approved && (topic === "ALL" || r.topic === topic));
  const topics = [...new Set(rows.filter((r) => r.approved).map((r) => r.topic))];
  const groups = topics.filter((t) => topic === "ALL" || t === topic);
  const count = (s: string) => rows.filter((r) => r.linkStatus === s).length;
  const lastChecked = rows.map((r) => r.lastCheckedAt).filter(Boolean).sort().at(-1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="field w-auto" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="ALL">All topics</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <span className="text-muted">
          <span className="text-accent">{count("OK")} ok</span> · <span className="text-warn">{count("FLAGGED")} to check by hand</span> ·{" "}
          <span className="text-bad">{count("DEAD")} dead</span>
          {lastChecked && <> · checked {new Date(lastChecked).toLocaleDateString("en-IN")}</>}
        </span>
        <span className="ml-auto flex gap-2">
          <button className="btn" disabled={checking} onClick={() => startCheck(() => recheckAll())}>
            {checking ? "Checking…" : "Re-check all"}
          </button>
          <button className="btn btn-accent" onClick={() => setAdding((a) => !a)}>
            {adding ? "Close" : "Add link"}
          </button>
        </span>
      </div>

      {adding && <ResourceForm onDone={() => setAdding(false)} />}

      {pending.length > 0 && (
        <section className="rounded-xl border border-warn/40 bg-surface p-4">
          <h2 className="font-medium">Proposed by the mentor — approve before they&apos;re used</h2>
          <ul className="mt-2 divide-y divide-line">
            {pending.map((r) => (
              <Item key={r.id} r={r} pendingApproval />
            ))}
          </ul>
        </section>
      )}

      {groups.map((t) => (
        <section key={t} className="rounded-xl border border-line bg-surface px-4 py-3">
          <h2 className="text-xs font-medium tracking-wide text-faint uppercase">{t}</h2>
          <ul className="mt-1 divide-y divide-line">
            {approved
              .filter((r) => r.topic === t)
              .map((r) => (
                <Item key={r.id} r={r} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Item({ r, pendingApproval }: { r: ResourceView; pendingApproval?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [busy, start] = useTransition();
  if (editing) return <li className="py-3"><ResourceForm r={r} onDone={() => setEditing(false)} /></li>;
  return (
    <li className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 ${busy ? "opacity-50" : ""}`}>
      <div className="min-w-0 flex-1">
        <a href={r.url} target="_blank" rel="noreferrer" className="hover:underline">
          {r.title}
        </a>
        <span className="ml-2 text-xs text-faint">{r.kind.toLowerCase()}</span>
        {r.description && <p className="text-sm text-muted">{r.description}</p>}
        {r.checkNote && r.linkStatus !== "OK" && <p className="text-xs text-faint">{r.checkNote}</p>}
      </div>
      <span className={`text-xs ${badge[r.linkStatus] ?? ""}`} title={r.httpStatus ? `HTTP ${r.httpStatus}` : undefined}>
        {badgeText[r.linkStatus] ?? r.linkStatus}
      </span>
      <span className="flex gap-2 text-xs text-faint">
        {pendingApproval ? (
          <>
            <button className="hover:text-accent" onClick={() => start(() => setApproved(r.id, true))}>approve</button>
            <button className="hover:text-bad" onClick={() => start(() => setApproved(r.id, false))}>reject</button>
          </>
        ) : (
          <>
            <button className="hover:text-ink" onClick={() => setEditing(true)}>edit</button>
            <button className="hover:text-bad" onClick={() => confirm(`Delete “${r.title}”?`) && start(() => deleteResource(r.id))}>
              delete
            </button>
          </>
        )}
      </span>
    </li>
  );
}

function ResourceForm({ r, onDone }: { r?: ResourceView; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (prev: unknown, fd: FormData) => {
    const res = await saveResource(prev, fd);
    if ("ok" in res) onDone();
    return res;
  }, null);
  return (
    <form action={action} className="grid gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
      {r && <input type="hidden" name="id" value={r.id} />}
      <input name="title" required defaultValue={r?.title} placeholder="Title" className="field" />
      <input name="url" required type="url" defaultValue={r?.url} placeholder="https://…" className="field" />
      <select name="topic" defaultValue={r?.topic ?? "DSA"} className="field">
        {RESOURCE_TOPICS.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <select name="kind" defaultValue={r?.kind ?? "ARTICLE"} className="field">
        {RESOURCE_KINDS.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <input name="description" defaultValue={r?.description ?? ""} placeholder="Why it's useful (optional)" className="field sm:col-span-2" />
      <div className="flex items-center gap-2 sm:col-span-2">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Saving & checking link…" : "Save"}</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        {state && "error" in state && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}
