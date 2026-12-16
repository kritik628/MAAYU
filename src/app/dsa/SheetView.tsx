"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, useTransition } from "react";
import type { ProblemRow, StepView } from "@/lib/dsa/queries";
import {
  PROBLEM_STATUS,
  PROBLEM_STATUS_LABEL,
  SELF_RATING,
  SELF_RATING_LABEL,
  type ProblemStatus,
  type SelfRating,
} from "@/lib/enums";
import { addExtraProblem, deleteExtraProblem, updateProgress, type ProgressPatch } from "./actions";

const done = (p: ProblemRow) => p.status !== "NOT_STARTED";
const revised = (p: ProblemRow) => p.revisionCount > 0 || p.status === "REVISED" || p.status === "MASTERED";
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

type Filter = "all" | "todo" | "solved" | "unrevised";

export function SheetView({ steps, extras }: { steps: StepView[]; extras: ProblemRow[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [showLessons, setShowLessons] = useState(false);
  const [openAll, setOpenAll] = useState<boolean | null>(null);

  const allPractice = useMemo(
    () => steps.flatMap((s) => s.subSteps.flatMap((ss) => ss.problems)).filter((p) => p.kind === "PRACTICE"),
    [steps],
  );
  const solved = allPractice.filter(done).length;
  const revisedN = allPractice.filter(revised).length;

  const match = (p: ProblemRow) => {
    if (p.kind === "LESSON" && !showLessons) return false;
    if (q && !`${p.title} ${p.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "todo") return p.kind === "PRACTICE" && !done(p);
    if (filter === "solved") return done(p);
    if (filter === "unrevised") return p.kind === "PRACTICE" && done(p) && !revised(p);
    return true;
  };
  const filtering = !!q || filter !== "all";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-serif text-2xl">Striver&apos;s A2Z</h1>
          <span className="text-sm text-muted">
            {solved}/{allPractice.length} solved · {revisedN} revised at least once
          </span>
        </div>
        <Bar value={pct(solved, allPractice.length)} className="mt-3 h-2" />
        <p className="mt-2 text-sm text-muted">
          {pct(solved, allPractice.length)}% of the sheet. Readiness can&apos;t hit 100% until every problem is solved
          <em> and</em> revised once.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <input className="field max-w-xs flex-1" placeholder="Search problems or patterns" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-auto" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All</option>
          <option value="todo">Not started</option>
          <option value="solved">Solved</option>
          <option value="unrevised">Solved, never revised</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input type="checkbox" checked={showLessons} onChange={(e) => setShowLessons(e.target.checked)} /> lessons
        </label>
        <button className="btn ml-auto" onClick={() => setOpenAll(!(openAll ?? false))}>
          {openAll ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <div className="space-y-2">
        {steps.map((s) => {
          const practice = s.subSteps.flatMap((ss) => ss.problems).filter((p) => p.kind === "PRACTICE");
          const n = practice.filter(done).length;
          const visibleSubs = s.subSteps.map((ss) => ({ ...ss, problems: ss.problems.filter(match) })).filter((ss) => ss.problems.length);
          if (filtering && !visibleSubs.length) return null;
          return (
            <details
              key={`${s.id}-${openAll}-${filtering}`}
              open={filtering || (openAll ?? false)}
              className="group rounded-xl border border-line bg-surface"
            >
              <summary className="flex items-center gap-3 px-4 py-3">
                <span className="w-6 text-right font-mono text-xs text-faint">{s.order}</span>
                <span className="flex-1 font-medium">{s.title}</span>
                <span className="hidden w-28 sm:block">
                  <Bar value={pct(n, practice.length)} className="h-1.5" />
                </span>
                <span className="w-14 text-right font-mono text-xs text-muted">
                  {n}/{practice.length}
                </span>
                <span className="text-faint transition group-open:rotate-90">›</span>
              </summary>
              <div className="border-t border-line px-2 pb-2 sm:px-4">
                {visibleSubs.map((ss) => (
                  <div key={ss.id} className="mt-3">
                    <h3 className="px-2 text-xs font-medium tracking-wide text-faint uppercase">{ss.title}</h3>
                    <ul className="mt-1 divide-y divide-line">
                      {ss.problems.map((p) => (
                        <Row key={p.id} p={p} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>

      <Extras extras={extras.filter(match)} />
    </div>
  );
}

function Bar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`w-full overflow-hidden rounded-full bg-surface-2 ${className}`}>
      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${value}%` }} />
    </div>
  );
}

const diffColor: Record<string, string> = { Easy: "text-accent", Medium: "text-warn", Hard: "text-bad" };

function Row({ p }: { p: ProblemRow }) {
  const [state, setState] = useState(p);
  const [pending, start] = useTransition();
  const [ticked, setTicked] = useState(false);

  const save = (patch: ProgressPatch, local: Partial<ProblemRow>) => {
    setState((s) => ({ ...s, ...local }));
    start(() => updateProgress(p.id, patch));
  };

  if (p.kind === "LESSON") {
    return (
      <li className="flex items-center gap-2 px-2 py-2 text-sm text-muted">
        <span className="font-mono text-xs text-faint">lesson</span>
        <a href={p.tufUrl ?? "#"} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">
          {p.title}
        </a>
        {p.videoUrl && <Ext href={p.videoUrl}>video</Ext>}
        {p.articleUrl && <Ext href={p.articleUrl}>article</Ext>}
      </li>
    );
  }

  const isDone = state.status !== "NOT_STARTED";
  return (
    <li className={`px-2 py-2.5 ${pending ? "opacity-70" : ""}`}>
      <div className="flex items-start gap-2.5">
        <button
          aria-label={isDone ? "Mark not started" : "Mark solved"}
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
            isDone ? "border-accent bg-accent text-accent-ink" : "border-line hover:border-muted"
          } ${ticked ? "tick" : ""}`}
          onClick={() => {
            const status: ProblemStatus = isDone ? "NOT_STARTED" : "SOLVED";
            setTicked(status === "SOLVED");
            save({ status }, { status, solvedAt: status === "SOLVED" ? (state.solvedAt ?? today()) : state.solvedAt });
          }}
        >
          {isDone ? "✓" : ""}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <a
              href={p.leetcodeUrl ?? p.tufUrl ?? "#"}
              target="_blank"
              rel="noreferrer"
              className={`hover:underline ${isDone ? "text-muted" : "text-ink"}`}
            >
              {p.title}
            </a>
            {p.lcDifficulty && <span className={`text-xs ${diffColor[p.lcDifficulty] ?? ""}`}>{p.lcDifficulty}</span>}
            {!p.lcDifficulty && p.difficulty && <span className="text-xs text-faint">{p.difficulty}</span>}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-faint">
            {p.leetcodeUrl && <Ext href={p.leetcodeUrl}>LeetCode</Ext>}
            {p.tufUrl && <Ext href={p.tufUrl}>TUF practice{p.isPremium ? " (plus)" : ""}</Ext>}
            {p.articleUrl && <Ext href={p.articleUrl}>article</Ext>}
            {p.videoUrl && <Ext href={p.videoUrl}>video</Ext>}
            {p.otherUrl && <Ext href={p.otherUrl}>link</Ext>}
            {p.notes[0] ? (
              <Link href={`/notebook/${p.notes[0].id}`} className="text-accent hover:underline" title={p.notes[0].title}>
                note{p.notes.length > 1 ? `s (${p.notes.length})` : ""}
              </Link>
            ) : (
              <Link href={`/notebook/new?problem=${p.id}`} className="hover:text-ink hover:underline">
                + note
              </Link>
            )}
            {p.tags.slice(0, 2).map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </div>
          {isDone && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <select
                className="field py-1 text-xs"
                value={state.status}
                onChange={(e) => {
                  const status = e.target.value as ProblemStatus;
                  save({ status }, { status });
                }}
              >
                {PROBLEM_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {PROBLEM_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <select
                className="field py-1 text-xs"
                value={state.selfRating ?? ""}
                onChange={(e) => {
                  const selfRating = (e.target.value || null) as SelfRating | null;
                  save({ selfRating }, { selfRating });
                }}
              >
                <option value="">How was it?</option>
                {SELF_RATING.map((s) => (
                  <option key={s} value={s}>
                    {SELF_RATING_LABEL[s]}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  placeholder="min"
                  className="field py-1 text-xs"
                  defaultValue={state.timeTakenMin ?? ""}
                  onBlur={(e) => {
                    const v = e.target.value === "" ? null : Math.max(0, parseInt(e.target.value, 10) || 0);
                    if (v !== state.timeTakenMin) save({ timeTakenMin: v }, { timeTakenMin: v });
                  }}
                />
                <span className="text-xs text-faint">min</span>
              </label>
              <input
                type="date"
                className="field py-1 text-xs"
                value={state.solvedAt ?? ""}
                onChange={(e) => {
                  const solvedAt = e.target.value || null;
                  save({ solvedAt }, { solvedAt });
                }}
              />
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline">
      {children}
    </a>
  );
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function Extras({ extras }: { extras: ProblemRow[] }) {
  const [state, action, pending] = useActionState(addExtraProblem, null);
  const [, start] = useTransition();
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h2 className="font-medium">Extra problems</h2>
      <p className="text-sm text-muted">Your own picks. Tagged “extra”, never counted in the sheet&apos;s numbers.</p>
      <form action={action} className="mt-3 grid gap-2 sm:grid-cols-[2fr_2fr_1fr_1fr_auto]">
        <input name="title" required placeholder="Title" className="field" />
        <input name="url" required type="url" placeholder="Problem URL" className="field" />
        <select name="difficulty" className="field" defaultValue="">
          <option value="">Difficulty</option>
          <option>Easy</option>
          <option>Medium</option>
          <option>Hard</option>
        </select>
        <input name="topic" placeholder="Topic" className="field" />
        <button className="btn btn-accent justify-center" disabled={pending}>
          Add
        </button>
      </form>
      {state && "error" in state && <p className="mt-2 text-sm text-bad">{state.error}</p>}
      {extras.length > 0 && (
        <div className="mt-3 divide-y divide-line">
          {extras.map((p) => (
            <div key={p.id} className="flex items-start">
              <ul className="flex-1">
                <Row p={p} />
              </ul>
              <button
                className="mt-2.5 px-2 text-xs text-faint hover:text-bad"
                onClick={() => confirm(`Delete “${p.title}”?`) && start(() => deleteExtraProblem(p.id))}
              >
                delete
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
