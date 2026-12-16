"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { finishStepTest } from "../../actions";
import { mmss, useTicker } from "../../ui";

type P = { id: number; title: string; difficulty: string | null; url: string };
type R = { problemId: number; solved: boolean; minutes: number | null };

export function StepTestRunner({
  test,
  problems,
}: {
  test: { id: number; step: string; minutes: number; startedAt: string; finished: boolean; score: number | null; results: R[] | null };
  problems: P[];
}) {
  const [results, setResults] = useState<R[]>(() => test.results ?? problems.map((p) => ({ problemId: p.id, solved: false, minutes: null })));
  const [score, setScore] = useState(test.finished ? test.score : null);
  const [pending, start] = useTransition();
  const sinceOpen = useTicker(score === null);
  // Elapsed since the test was created on the server (survives reloads).
  const [offset] = useState(() => Math.max(0, Math.floor((Date.now() - new Date(test.startedAt).getTime()) / 1000) - 0));
  const elapsed = offset + sinceOpen;
  const left = test.minutes * 60 - elapsed;
  const set = (id: number, patch: Partial<R>) => setResults((rs) => rs.map((r) => (r.problemId === id ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-faint">{test.step === "Mixed revision test" ? test.step : `Step test · ${test.step}`}</p>
          <h1 className="font-serif text-2xl">{problems.length} {test.step === "Mixed revision test" ? "problems across your topics" : "unseen problems"}, {test.minutes} min</h1>
        </div>
        {score === null && <span className={`font-mono text-2xl tabular-nums ${left < 0 ? "text-bad" : left < 600 ? "text-warn" : "text-muted"}`}>{left < 0 ? `+${mmss(-left)}` : mmss(left)}</span>}
      </header>

      <ol className="space-y-3">
        {problems.map((p, i) => {
          const r = results.find((x) => x.problemId === p.id)!;
          return (
            <li key={p.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-xs text-faint">{i + 1}</span>
                <a href={p.url} target="_blank" rel="noreferrer" className="flex-1 hover:underline">{p.title}</a>
                {p.difficulty && <span className="text-xs text-faint">{p.difficulty}</span>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled={score !== null} checked={r.solved} onChange={(e) => set(p.id, { solved: e.target.checked, minutes: e.target.checked ? (r.minutes ?? Math.round(elapsed / 60)) : null })} />
                  Accepted
                </label>
                {r.solved && (
                  <label className="flex items-center gap-1 text-xs text-muted">
                    <input type="number" disabled={score !== null} className="field w-20 py-1 text-xs" value={r.minutes ?? ""} onChange={(e) => set(p.id, { minutes: e.target.value === "" ? null : Number(e.target.value) })} /> min
                  </label>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {score === null ? (
        <button className="btn btn-accent" disabled={pending} onClick={() => start(async () => { const r = await finishStepTest(test.id, results); if ("score" in r) setScore(r.score ?? 0); })}>
          Submit test
        </button>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <p className="font-serif text-xl">Score {Math.round((score ?? 0) * 100)}%</p>
          <p className="mt-1 text-muted">
            {test.step === "Mixed revision test"
              ? (score ?? 0) >= 0.67
                ? "Old topics are holding up."
                : "Some old topics have slipped. They get more weight in your learning-speed model and the next re-plan."
              : (score ?? 0) >= 0.67
                ? "Step looks solid. Move on."
                : "This step needs more practice before moving on. Unsolved ones stay on the sheet; redo them after the editorial."}
          </p>
          <Link href="/revise" className="mt-3 inline-block text-accent hover:underline">Back to revision</Link>
        </section>
      )}
    </div>
  );
}
