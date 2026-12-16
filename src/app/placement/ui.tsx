"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { STATUSES, STATUS_LABEL } from "@/lib/placement/core";
import { LEADERSHIP_PRINCIPLES } from "@/lib/mocks/core";
import { deleteResume, deleteStory, recheck, research, reviewWithAi, saveCompany, saveHr, saveStory, setCompanyStatus, submitResume, toggleCheck } from "./actions";

const TABS = [
  { href: "/placement", label: "Companies" },
  { href: "/placement/resume", label: "Resume" },
  { href: "/placement/stories", label: "STAR stories" },
  { href: "/placement/hr", label: "HR prep" },
];

export function SubNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line text-sm">
      {TABS.map((t) => {
        const active = t.href === "/placement" ? path === "/placement" || /^\/placement\/\d+/.test(path) : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={`-mb-px border-b-2 px-3 py-2 whitespace-nowrap ${active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function StatusSelect({ id, status }: { id: number; status: string }) {
  const [pending, go] = useTransition();
  return (
    <select aria-label="Status" className="field py-1 text-sm" value={status} disabled={pending} onChange={(e) => go(() => setCompanyStatus(id, e.target.value))}>
      {STATUSES.map((s) => (
        <option key={s} value={s}>{STATUS_LABEL[s]}</option>
      ))}
    </select>
  );
}

export function ResearchButton({ id, again }: { id: number; again: boolean }) {
  const [pending, go] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={`btn text-sm ${again ? "" : "btn-accent"}`} disabled={pending} onClick={() => go(async () => setErr((await research(id)).error ?? null))}>
        {pending ? "Searching the web… (up to a minute)" : again ? "Research again" : "Research with Senior"}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </span>
  );
}

const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : "");

export function CompanyForm({ c }: { c: { id: number; status: string; role: string | null; cgpaCutoff: number | null; eligibility: string | null; oaAt: string | null; interviewAt: string | null; myNotes: string | null; processNotes: string | null } }) {
  const [state, action, pending] = useActionState(saveCompany.bind(null, c.id), {});
  return (
    <form action={action} className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="text-xs text-faint">Status</span>
          <select name="status" defaultValue={c.status} className="field w-full">
            {STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">Role</span>
          <input name="role" defaultValue={c.role ?? ""} className="field w-full" placeholder="SDE-1 / SDE intern + FTE" maxLength={100} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">CGPA cutoff</span>
          <input name="cgpaCutoff" type="number" step="0.01" min="0" max="10" defaultValue={c.cgpaCutoff ?? ""} className="field w-full" />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">OA (IST)</span>
          <input name="oaAt" type="datetime-local" defaultValue={toLocal(c.oaAt)} className="field w-full" />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">Interview (IST)</span>
          <input name="interviewAt" type="datetime-local" defaultValue={toLocal(c.interviewAt)} className="field w-full" />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">Eligibility (branches, backlogs…)</span>
          <input name="eligibility" defaultValue={c.eligibility ?? ""} className="field w-full" maxLength={500} />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-faint">My notes (from the placement cell, seniors, the PPT)</span>
        <textarea name="myNotes" defaultValue={c.myNotes ?? ""} rows={3} className="field w-full" maxLength={5000} />
      </label>
      <details>
        <summary className="cursor-pointer text-xs text-faint">Edit process notes (Markdown)</summary>
        <textarea name="processNotes" defaultValue={c.processNotes ?? ""} rows={10} className="field mt-2 w-full font-mono text-xs" maxLength={20000} />
      </details>
      <div className="flex items-center gap-3">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        {state.error && <span className="text-bad">{state.error}</span>}
        {state.ok && <span className="text-accent">Saved.</span>}
      </div>
    </form>
  );
}

export function CheckItem({ id, eventKey, item, text, href, done }: { id: number; eventKey: string; item: string; text: string; href?: string; done: boolean }) {
  const [pending, go] = useTransition();
  return (
    <li className="flex items-start gap-2">
      <input type="checkbox" className="tick mt-0.5" aria-label="Done" checked={done} disabled={pending} onChange={(e) => go(() => toggleCheck(id, eventKey, item, e.target.checked))} />
      <span className={done ? "text-faint line-through" : ""}>
        {text}
        {href && (
          <Link href={href} className="ml-1 text-xs text-accent hover:underline">open</Link>
        )}
      </span>
    </li>
  );
}

// ───────── resume ─────────

export function ResumeForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(submitResume, {});
  return (
    <form action={action} className="space-y-2">
      <textarea name="text" defaultValue={initial} rows={12} className="field w-full font-mono text-xs" placeholder="Paste your resume as plain text (open the PDF, select all, copy)." maxLength={20000} />
      <div className="flex items-center gap-3">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Checking…" : "Check resume"}</button>
        {state.error && <span className="text-sm text-bad">{state.error}</span>}
        <span className="text-xs text-faint">Stays on this computer; it goes to the AI only if you click “Review with AI”.</span>
      </div>
    </form>
  );
}

export function ResumeButtons({ id, hasReview }: { id: number; hasReview: boolean }) {
  const [pending, go] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn text-sm" disabled={pending} onClick={() => go(() => recheck(id))}>Re-check against milestones</button>
      <button type="button" className="btn text-sm" disabled={pending} onClick={() => go(async () => setErr((await reviewWithAi(id)).error ?? null))}>
        {pending ? "Working…" : hasReview ? "Review with AI again" : "Review with AI"}
      </button>
      <button type="button" className="text-xs text-faint hover:text-bad" disabled={pending} onClick={() => confirm("Delete this resume version permanently?") && go(() => deleteResume(id))}>delete</button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}

// ───────── STAR ─────────

export type StoryView = { id: number; title: string; situation: string; task: string; action: string; result: string; principles: string[] };

export function StoryForm({ s, onDone }: { s?: StoryView; onDone?: () => void }) {
  const [state, action, pending] = useActionState(async (prev: unknown, form: FormData) => {
    const r = await saveStory(s?.id ?? null, prev, form);
    if (r.ok) onDone?.();
    return r;
  }, {});
  const field = (name: keyof StoryView, label: string, hint: string, rows = 2) => (
    <label className="block space-y-1">
      <span className="text-xs text-faint">{label} <span className="text-faint">· {hint}</span></span>
      <textarea name={name} defaultValue={(s?.[name] as string) ?? ""} rows={rows} className="field w-full" />
    </label>
  );
  return (
    <form action={action} className="space-y-2 text-sm" key={s?.id ?? "new"}>
      <input name="title" defaultValue={s?.title ?? ""} className="field w-full" placeholder="Short title, e.g. 'Double bookings in BarberBook'" maxLength={120} />
      {field("situation", "Situation", "context in 1–2 lines")}
      {field("task", "Task", "what you were responsible for")}
      {field("action", "Action", "what YOU did, step by step, with 'I' not 'we'", 4)}
      {field("result", "Result", "outcome with a number; what you learned")}
      <fieldset>
        <legend className="mb-1 text-xs text-faint">Leadership Principles this story shows</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {LEADERSHIP_PRINCIPLES.map((p) => (
            <label key={p.key} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" name="lp" value={p.key} defaultChecked={s?.principles.includes(p.key)} />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Saving…" : s ? "Save story" : "Add story"}</button>
        {onDone && s && <button type="button" className="text-xs text-faint" onClick={onDone}>cancel</button>}
        {state.error && <span className="text-bad">{state.error}</span>}
      </div>
    </form>
  );
}

export function StoryCard({ s }: { s: StoryView }) {
  const [editing, setEditing] = useState(false);
  const [pending, go] = useTransition();
  const complete = !!(s.situation && s.task && s.action && s.result);
  if (editing) return <StoryForm s={s} onDone={() => setEditing(false)} />;
  return (
    <article className="space-y-1 text-sm">
      <div className="flex items-baseline gap-2">
        <h3 className="flex-1 font-medium">{s.title}</h3>
        {!complete && <span className="text-xs text-warn">incomplete</span>}
        <button type="button" className="text-xs text-accent hover:underline" onClick={() => setEditing(true)}>edit</button>
        <button type="button" className="text-xs text-faint hover:text-bad" disabled={pending} onClick={() => confirm("Delete this story permanently?") && go(() => deleteStory(s.id))}>delete</button>
      </div>
      <p className="text-xs text-muted">{s.principles.map((k) => LEADERSHIP_PRINCIPLES.find((p) => p.key === k)?.name ?? k).join(" · ") || "no principles tagged"}</p>
      <dl className="grid gap-1 sm:grid-cols-[6rem_1fr]">
        {(["situation", "task", "action", "result"] as const).map((k) => (
          <div key={k} className="contents">
            <dt className="text-xs text-faint capitalize">{k}</dt>
            <dd className="whitespace-pre-wrap">{s[k] || <span className="text-faint">—</span>}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

// ───────── HR ─────────

export function HrItem({ k, q, tip, answer }: { k: string; q: string; tip: string; answer: string }) {
  const [value, setValue] = useState(answer);
  const [saved, setSaved] = useState(answer);
  const [pending, go] = useTransition();
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  return (
    <li className="space-y-1">
      <div className="flex items-baseline gap-2">
        <span className="flex-1 font-medium">{q}</span>
        {saved.trim() ? <span className="text-xs text-accent">prepared</span> : <span className="text-xs text-faint">not prepared</span>}
      </div>
      <p className="text-xs text-muted">{tip}</p>
      <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={3} className="field w-full text-sm" maxLength={4000} placeholder="Your answer, in your own words. Bullet points are fine; say it out loud after." />
      <div className="flex items-center gap-3 text-xs text-faint">
        <span>{words} words · ~{words ? Math.max(1, Math.round(words / 2.3)) : 0} s spoken</span>
        {value !== saved && (
          <button type="button" className="btn text-xs" disabled={pending} onClick={() => go(async () => { await saveHr(k, value); setSaved(value); })}>
            {pending ? "Saving…" : "Save"}
          </button>
        )}
      </div>
    </li>
  );
}
