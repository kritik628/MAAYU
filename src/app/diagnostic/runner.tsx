"use client";

import { useState, useTransition } from "react";
import { mmss, useTicker } from "../revise/ui";
import { finishDiagnostic } from "./actions";

type P = { problemId: number; pattern: string; title: string; url: string; level: string };
type Q = { id: string; subject: string; q: string; options: string[] };
type R = { problemId: number; pattern: string; result: "SOLVED" | "PARTIAL" | "NOT_SOLVED"; minutes: number | null };

export function DiagnosticRunner({ id, minutes, startedAt, problems, quiz }: { id: number; minutes: number; startedAt: string; problems: P[]; quiz: Q[] }) {
  const [results, setResults] = useState<R[]>(() => problems.map((p) => ({ problemId: p.problemId, pattern: p.pattern, result: "NOT_SOLVED", minutes: null })));
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sinceOpen = useTicker(true);
  const [offset] = useState(() => Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)));
  const left = minutes * 60 - (offset + sinceOpen);
  const set = (pid: number, patch: Partial<R>) => setResults((rs) => rs.map((r) => (r.problemId === pid ? { ...r, ...patch } : r)));
  const unanswered = quiz.filter((q) => answers[q.id] === undefined).length;

  return (
    <div className="space-y-8">
      <div className="sticky top-12 z-10 -mx-4 flex items-baseline justify-between border-b border-line bg-bg/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <span className="text-sm text-muted">Part 1: problems · Part 2: CS quiz</span>
        <span className={`font-mono text-xl tabular-nums ${left < 0 ? "text-bad" : left < 900 ? "text-warn" : "text-muted"}`}>{left < 0 ? `+${mmss(-left)}` : mmss(left)}</span>
      </div>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Part 1: {problems.length} unseen problems</h2>
        <p className="text-sm text-muted">One per core pattern. Solve them on LeetCode in any order. No editorials, no hints. Record honestly: this sets your plan.</p>
        <ol className="space-y-3">
          {problems.map((p, i) => {
            const r = results.find((x) => x.problemId === p.problemId)!;
            return (
              <li key={p.problemId} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-xs text-faint">{i + 1}</span>
                  <a href={p.url} target="_blank" rel="noreferrer" className="flex-1 hover:underline">
                    {p.title}
                  </a>
                  <span className="text-xs text-faint">
                    {p.pattern} · {p.level}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  {(["SOLVED", "PARTIAL", "NOT_SOLVED"] as const).map((v) => (
                    <label key={v} className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${r.result === v ? "border-accent text-ink" : "border-line text-muted"}`}>
                      <input type="radio" className="sr-only" name={`r${p.problemId}`} checked={r.result === v} onChange={() => set(p.problemId, { result: v })} />
                      {v === "SOLVED" ? "accepted" : v === "PARTIAL" ? "partly (some tests / right idea)" : "not solved"}
                    </label>
                  ))}
                  {r.result !== "NOT_SOLVED" && (
                    <label className="flex items-center gap-1 text-xs text-muted">
                      <input
                        type="number"
                        min={0}
                        max={600}
                        className="field w-20 py-1 text-xs"
                        value={r.minutes ?? ""}
                        onChange={(e) => set(p.problemId, { minutes: e.target.value === "" ? null : Number(e.target.value) })}
                      />{" "}
                      min
                    </label>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Part 2: CS fundamentals ({quiz.length} questions)</h2>
        <ol className="space-y-4">
          {quiz.map((q, i) => (
            <li key={q.id} className="rounded-xl border border-line bg-surface p-4 text-sm">
              <p>
                <span className="mr-2 font-mono text-xs text-faint">
                  {i + 1} · {q.subject}
                </span>
                {q.q}
              </p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {q.options.map((o, oi) => (
                  <label key={o} className={`flex cursor-pointer gap-2 rounded-lg border px-3 py-2 ${answers[q.id] === oi ? "border-accent" : "border-line"}`}>
                    <input type="radio" name={q.id} checked={answers[q.id] === oi} onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))} />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="space-y-2">
        {unanswered > 0 && <p className="text-xs text-faint">{unanswered} quiz question{unanswered > 1 ? "s" : ""} unanswered (they count as wrong).</p>}
        {err && <p className="text-sm text-bad">{err}</p>}
        <button
          className="btn btn-accent"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await finishDiagnostic(id, { results, answers });
              if (r && "error" in r) setErr(r.error ?? "failed");
            })
          }
        >
          {pending ? "Grading and building your roadmap…" : "Submit diagnostic"}
        </button>
      </div>
    </div>
  );
}
