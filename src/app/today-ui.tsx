"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { PlanNote } from "@/lib/ai/senior";
import { finishPlanTask, requestPlanNote, setItemDone, skipItem, submitCheckIn, unskipItem } from "./today-actions";

// ───────── Check-in ─────────

export interface CheckInDefaults {
  didYesterday: string;
  hours: number;
  energy: "LOW" | "OK" | "HIGH";
  blockers: string;
  contests: { name: string; time: string }[];
  skipContest: boolean;
}

export function CheckInForm({ d, editing, onCancel }: { d: CheckInDefaults; editing?: boolean; onCancel?: () => void }) {
  const [state, action, pending] = useActionState(submitCheckIn, {});
  // Re-plan done: close the edit form so the new plan shows
  useEffect(() => {
    if (state.ok) onCancel?.();
  }, [state, onCancel]);
  const [energy, setEnergy] = useState(d.energy);
  const [hours, setHours] = useState(String(d.hours));
  const h = Number(hours);
  const badDay = energy === "LOW" || (hours !== "" && h < 1);
  return (
    <form action={action} className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="font-serif text-xl">{editing ? "Update today's check-in" : "Check in"}</h2>

      <label className="block space-y-1 text-sm">
        <span className="text-muted">What did you actually do yesterday?</span>
        <textarea name="didYesterday" rows={3} defaultValue={d.didYesterday} className="field" placeholder="Nothing tracked yesterday. Be honest: even 'nothing' is useful." />
        <span className="text-xs text-faint">Prefilled from LeetCode/Codeforces and yesterday&apos;s plan. Fix anything that&apos;s wrong.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Hours you can give today</span>
          <input name="hours" type="number" min={0} max={16} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} className="field" required />
        </label>
        <fieldset className="space-y-1 text-sm">
          <legend className="text-muted">Energy</legend>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {(["LOW", "OK", "HIGH"] as const).map((e) => (
              <label key={e} className={`cursor-pointer rounded-lg border px-3 py-2 text-center ${energy === e ? "border-accent text-ink" : "border-line text-muted"}`}>
                <input type="radio" name="energy" value={e} checked={energy === e} onChange={() => setEnergy(e)} className="sr-only" />
                {e.toLowerCase()}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <label className="block space-y-1 text-sm">
        <span className="text-muted">Anything blocking you today? (exam, college event…)</span>
        <input name="blockers" defaultValue={d.blockers} className="field" placeholder="optional" />
      </label>

      {d.contests.length > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="skipContest" defaultChecked={d.skipContest} className="mt-1" />
          <span>
            I can&apos;t do {d.contests.map((c) => `${c.name} (${c.time})`).join(", ")} live today
            <span className="block text-xs text-faint">It gets marked &quot;virtual later&quot; instead.</span>
          </span>
        </label>
      )}

      {badDay && <p className="text-sm text-warn">That&apos;s a minimum-viable day: 1 problem + 15 min revision. The streak survives.</p>}
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-accent" disabled={pending}>
          {pending ? "Planning…" : editing ? "Re-plan today" : "Plan my day"}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {editing && <p className="text-xs text-faint">Ticked items stay; the rest is rebuilt around the time left.</p>}
    </form>
  );
}

// ───────── Plan ─────────

export interface ItemView {
  id: number;
  kind: string;
  title: string;
  url: string | null;
  minutes: number;
  detail: string | null;
  status: string;
  section: string;
  carryCount: number;
  taskId: number | null;
}

export const KIND_LABEL: Record<string, string> = {
  CONTEST: "Contest",
  UPSOLVE: "Upsolve",
  DSA_REVISION: "Revise",
  DSA_NEW: "New problem",
  PROJECT: "BarberBook",
  PREP: "Interview prep",
  CS: "CS",
};

function external(url: string | null) {
  return !!url && /^https?:/.test(url);
}

function Item({ it, tip }: { it: ItemView; tip?: string }) {
  const [status, setStatus] = useState(it.status);
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState(false);
  const done = status === "DONE";
  const skipped = status === "SKIPPED";
  const toggle = () => {
    const next = !done;
    setStatus(next ? "DONE" : "TODO");
    if (next) setFlash(true);
    start(() => setItemDone(it.id, next));
  };
  return (
    <li className={`flex gap-3 px-4 py-3 ${skipped ? "opacity-50" : ""}`}>
      <button
        onClick={toggle}
        disabled={skipped}
        aria-label={done ? `Mark "${it.title}" not done` : `Mark "${it.title}" done`}
        onAnimationEnd={() => setFlash(false)}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${done ? "border-accent bg-accent text-accent-ink" : "border-muted"} ${flash ? "tick" : ""}`}
      >
        {done && (
          <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
            <path d="M2.5 6.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xs text-faint">{KIND_LABEL[it.kind] ?? it.kind}</span>
          {it.url ? (
            external(it.url) ? (
              <a href={it.url} target="_blank" rel="noreferrer" className={`hover:underline ${done ? "text-muted line-through" : ""}`}>
                {it.title}
              </a>
            ) : (
              <Link href={it.url} className={`hover:underline ${done ? "text-muted line-through" : ""}`}>
                {it.title}
              </Link>
            )
          ) : (
            <span className={done ? "text-muted line-through" : ""}>{it.title}</span>
          )}
          {it.carryCount > 0 && <span className={`text-xs ${it.carryCount >= 2 ? "text-bad" : "text-warn"}`}>carried {it.carryCount}×</span>}
        </div>
        {it.detail && <div className="text-xs text-muted">{it.detail}</div>}
        {tip && <div className="mt-0.5 text-xs text-accent">Maayu: {tip}</div>}
        {!done && !skipped && (
          <div className="mt-1 flex gap-3 text-xs">
            {it.kind !== "CONTEST" && (
              <Link href={`/focus/${it.id}`} className="text-accent hover:underline">
                focus
              </Link>
            )}
            {it.kind === "PROJECT" && it.taskId && (
              <button
                className="text-accent hover:underline"
                disabled={pending}
                onClick={() => {
                  setStatus("DONE");
                  setFlash(true);
                  start(async () => void (await finishPlanTask(it.id)));
                }}
              >
                task finished
              </button>
            )}
            <button className="text-faint hover:text-bad" disabled={pending} onClick={() => { setStatus("SKIPPED"); start(() => skipItem(it.id)); }}>
              skip
            </button>
          </div>
        )}
        {skipped && (
          <button className="mt-1 text-xs text-faint hover:underline" onClick={() => { setStatus("TODO"); start(() => unskipItem(it.id)); }}>
            undo skip
          </button>
        )}
      </div>
      <span className="shrink-0 font-mono text-xs text-muted tabular-nums">{it.minutes}m</span>
    </li>
  );
}

export function PlanView({
  planId,
  mode,
  items,
  notes,
  note,
  aiOn,
  checkIn,
}: {
  planId: number;
  mode: string;
  items: ItemView[];
  notes: string[];
  note: PlanNote | null;
  aiOn: boolean;
  checkIn: CheckInDefaults;
}) {
  const [editing, setEditing] = useState(false);
  const active = items.filter((i) => i.status !== "SKIPPED");
  const doneMin = active.filter((i) => i.status === "DONE").reduce((a, i) => a + i.minutes, 0);
  const totalMin = active.reduce((a, i) => a + i.minutes, 0);
  const pct = totalMin ? Math.round((doneMin / totalMin) * 100) : 0;
  const tips = new Map((note?.tips ?? []).map((t) => [t.itemIndex, t.tip]));

  if (editing) return <CheckInForm d={checkIn} editing onCancel={() => setEditing(false)} />;
  const mvd = items.filter((i) => i.section === "MVD");
  const main = items.filter((i) => i.section !== "MVD");
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-serif text-xl">Today&apos;s plan</h2>
        {mode !== "NORMAL" && <span className="rounded-full border border-line px-2 py-0.5 text-xs text-warn">{mode === "BAD_DAY" ? "minimum viable day" : "contest day"}</span>}
        <span className="flex-1" />
        <span className="font-mono text-xs text-muted">
          {Math.round(doneMin / 6) / 10} / {Math.round(totalMin / 6) / 10} h · {pct}%
        </span>
        <button className="text-xs text-muted hover:underline" onClick={() => setEditing(true)}>
          change check-in
        </button>
      </div>
      <div className="h-1 rounded-full bg-surface-2">
        <div className="h-1 rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
      {notes.length > 0 && (
        <ul className="space-y-1 text-sm text-muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {[mvd, main].map(
        (group, gi) =>
          group.length > 0 && (
            <div key={gi}>
              {gi === 1 && mvd.length > 0 && <div className="mb-1 text-xs text-faint">If you get a second wind</div>}
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {group.map((it) => (
                  <Item key={it.id} it={it} tip={tips.get(items.indexOf(it))} />
                ))}
              </ul>
            </div>
          ),
      )}
      {pct === 100 && <p className="tick text-sm text-accent">All done for today. Stop here; tomorrow&apos;s plan builds on this.</p>}
      <SeniorNote planId={planId} note={note} aiOn={aiOn} />
    </section>
  );
}

function SeniorNote({ planId, note, aiOn }: { planId: number; note: PlanNote | null; aiOn: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const asked = useRef(false);
  // Ask once automatically after a fresh check-in.
  useEffect(() => {
    if (!aiOn || note || asked.current) return;
    asked.current = true;
    start(async () => {
      const r = await requestPlanNote(planId);
      if ("error" in r) setErr(r.error);
    });
  }, [aiOn, note, planId]);

  if (!aiOn) return <p className="text-xs text-faint">Maayu&apos;s daily review is off: <Link href="/connect" className="underline">connect Gemini</Link> to get it.</p>;
  if (!note)
    return (
      <p className="text-xs text-muted">
        {pending ? "Maayu is reading your check-in…" : err ? <span className="text-bad">{err}</span> : null}
      </p>
    );
  return (
    <div className="rounded-xl border border-line bg-surface p-4 text-sm">
      <div className="mb-1 text-xs tracking-wide text-faint uppercase">Maayu</div>
      <p className="font-serif text-base leading-snug">{note.whyThisPlan}</p>
      {(note.yesterday.wentWell.length > 0 || note.yesterday.wentWrong.length > 0) && (
        <div className="mt-2 grid gap-2 text-muted sm:grid-cols-2">
          {note.yesterday.wentWell.length > 0 && <div>Yesterday ✓ {note.yesterday.wentWell.join(" · ")}</div>}
          {note.yesterday.wentWrong.length > 0 && <div>Yesterday ✗ {note.yesterday.wentWrong.join(" · ")}</div>}
        </div>
      )}
      <p className="mt-2">
        <span className="text-accent">Fix for today:</span> {note.yesterday.oneFix}
      </p>
    </div>
  );
}
