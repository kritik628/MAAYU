"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { submitOa } from "../../actions";
import { mmss, useTicker } from "../../../revise/ui";

type P = { id: number; title: string; difficulty: string | null; url: string };
type Item = { id: string; q: string; options: string[]; answer: number | null; why: string | null };
type Section = { key: string; label: string; minutes: number; items: Item[] };
type PR = { problemId: number; result: "SOLVED" | "PARTIAL" | "NOT"; minutes: number | null };
type Done = { results: { problems?: PR[]; sections?: { key: string; label: string; right: number; total: number }[]; dsa?: number; sectionScore?: number }; answers: Record<string, string> };

export function OaRunner({ sim, problems, sections, done }: { sim: { id: number; kind: string; label: string; minutes: number; dsaMinutes: number; startedAt: string; score: number | null }; problems: P[]; sections: Section[]; done: Done | null }) {
  const [res, setRes] = useState<PR[]>(() => done?.results.problems ?? problems.map((p) => ({ problemId: p.id, result: "NOT", minutes: null })));
  const [answers, setAnswers] = useState<Record<string, string>>(done?.answers ?? {});
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const finished = !!done;
  const tick = useTicker(!finished);
  const [offset] = useState(() => Math.max(0, Math.floor((Date.now() - new Date(sim.startedAt).getTime()) / 1000)));
  const left = sim.minutes * 60 - (offset + tick);
  const set = (id: number, patch: Partial<PR>) => setRes((rs) => rs.map((r) => (r.problemId === id ? { ...r, ...patch } : r)));
  const pct = (x: number | undefined | null) => `${Math.round((x ?? 0) * 100)}%`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-faint">
            <Link href="/tests" className="hover:underline">Tests</Link> · OA simulation
          </p>
          <h1 className="font-serif text-2xl">{sim.label}</h1>
          {!finished && <p className="text-sm text-muted">Exam rules: no editorials, no AI, no switching tabs except LeetCode. Coding first ({sim.dsaMinutes} min), then the sections.</p>}
        </div>
        {!finished && <span className={`font-mono text-2xl tabular-nums ${left < 0 ? "text-bad" : left < 600 ? "text-warn" : "text-muted"}`}>{left < 0 ? `+${mmss(-left)}` : mmss(left)}</span>}
      </header>

      {finished && (
        <section className="rounded-xl border border-line bg-surface p-4">
          <p className="font-serif text-2xl">{pct(sim.score)}</p>
          <p className="text-sm text-muted">
            Coding {pct(done.results.dsa)}
            {done.results.sections?.map((s) => ` · ${s.label} ${s.right}/${s.total}`)}
          </p>
          <p className="mt-2 text-sm">
            {(done.results.dsa ?? 0) >= 0.75
              ? "Coding is at OA level. Keep the sections sharp."
              : (done.results.dsa ?? 0) >= 0.5
                ? "One problem down: real OAs usually need both fully passing to move ahead. Upsolve the other today."
                : "Coding is below the OA bar. Upsolve both problems today; these topics get more weight in the next re-plan."}
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Coding · {problems.length} problems</h2>
        {problems.map((p, i) => {
          const r = res.find((x) => x.problemId === p.id)!;
          return (
            <div key={p.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-xs text-faint">{i + 1}</span>
                <a href={p.url} target="_blank" rel="noreferrer" className="flex-1 hover:underline">{p.title}</a>
                {p.difficulty && <span className="text-xs text-faint">{p.difficulty}</span>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {(["SOLVED", "PARTIAL", "NOT"] as const).map((x) => (
                  <button key={x} type="button" disabled={finished} onClick={() => set(p.id, { result: x, minutes: x === "NOT" ? null : (r.minutes ?? Math.round((offset + tick) / 60)) })} className={`btn text-xs ${r.result === x ? "btn-accent" : ""}`}>
                    {x === "SOLVED" ? "All tests passed" : x === "PARTIAL" ? "Some tests" : "Not solved"}
                  </button>
                ))}
                {r.result !== "NOT" && (
                  <label className="flex items-center gap-1 text-xs text-muted">
                    <input type="number" disabled={finished} className="field w-20 py-1 text-xs" value={r.minutes ?? ""} onChange={(e) => set(p.id, { minutes: e.target.value === "" ? null : Number(e.target.value) })} /> min
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {sections.map((s) => (
        <section key={s.key} className="space-y-3">
          <h2 className="text-xs font-medium tracking-wide text-faint uppercase">
            {s.label} · {s.items.length} questions · ~{s.minutes} min
          </h2>
          {s.items.map((it, n) => {
            const k = `${s.key}:${it.id}`;
            const chosen = answers[k];
            const wrong = finished && it.answer != null && Number(chosen) !== it.answer;
            return (
              <div key={k} className="space-y-1 rounded-xl border border-line bg-surface p-4">
                <p className="text-sm">
                  <span className="mr-2 font-mono text-xs text-faint">{n + 1}</span>
                  {it.q}
                </p>
                {it.options.map((o, i) => (
                  <label key={i} className={`flex items-start gap-2 rounded-lg px-2 py-1 text-sm ${finished && it.answer === i ? "text-accent" : finished && chosen === String(i) ? "text-bad" : ""}`}>
                    <input type="radio" className="mt-1" name={k} disabled={finished} checked={chosen === String(i)} onChange={() => setAnswers((a) => ({ ...a, [k]: String(i) }))} />
                    <span>{o}</span>
                  </label>
                ))}
                {finished && (wrong || s.key === "workstyle") && it.why && <p className="text-xs text-muted">{it.why}</p>}
              </div>
            );
          })}
        </section>
      ))}

      {!finished ? (
        <div className="space-y-2">
          {err && <p className="text-sm text-bad">{err}</p>}
          <button
            className="btn btn-accent"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await submitOa(sim.id, res, answers);
                if ("error" in r && r.error) setErr(r.error);
                else location.reload();
              })
            }
          >
            {pending ? "Submitting…" : "Submit simulation"}
          </button>
        </div>
      ) : (
        <Link href="/tests" className="text-sm text-accent hover:underline">Back to tests</Link>
      )}
    </div>
  );
}
