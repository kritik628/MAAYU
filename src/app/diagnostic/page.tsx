import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { DIAGNOSTIC_QUIZ } from "../../../data/phase3-data";
import { levelOf } from "@/lib/planner/service";
import type { DiagResult } from "@/lib/planner/diagnostic";
import { patternStrength } from "@/lib/planner/diagnostic";
import { DiagnosticRunner } from "./runner";
import { startDiagnostic } from "./actions";

export const metadata = { title: "Diagnostic · Senior" };

export default function DiagnosticPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl">Diagnostic</h1>
        <p className="text-sm text-muted">Sets your real baseline so the roadmap stops guessing: 6 unseen problems (one per core pattern) and a 12-question CS quiz. About 2 hours.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

function StartButton({ label }: { label: string }) {
  return (
    <form action={startDiagnostic}>
      <button className="btn btn-accent">{label}</button>
    </form>
  );
}

async function Content() {
  await connection();
  const open = await db.diagnostic.findFirst({ where: { finishedAt: null }, orderBy: { id: "desc" } });
  if (open) {
    const picked = JSON.parse(open.problemsJson) as { problemId: number; pattern: string }[];
    const problems = await db.problem.findMany({ where: { id: { in: picked.map((p) => p.problemId) } } });
    return (
      <DiagnosticRunner
        id={open.id}
        minutes={open.minutes}
        startedAt={open.startedAt.toISOString()}
        problems={picked.map((p) => {
          const pr = problems.find((x) => x.id === p.problemId)!;
          return { problemId: p.problemId, pattern: p.pattern, title: pr.title, url: pr.leetcodeUrl ?? pr.tufUrl ?? "#", level: levelOf(pr) };
        })}
        quiz={DIAGNOSTIC_QUIZ.map(({ id, subject, q, options }) => ({ id, subject, q, options }))}
      />
    );
  }

  const last = await db.diagnostic.findFirst({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" } });
  if (!last)
    return (
      <section className="space-y-3 rounded-xl border border-line bg-surface p-5 text-sm">
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Block 2 hours with no distractions. The timer starts when you press Start and keeps running if you reload.</li>
          <li>Problems: one unseen A2Z problem each for Binary Search, Sliding Window, Stack, Trees, Graphs and DP, LeetCode Medium where possible.</li>
          <li>No editorials, no AI, no hints. A wrong baseline gives you a wrong plan.</li>
          <li>Then 12 CS questions: OOPs, DBMS, OS, CN.</li>
        </ul>
        <StartButton label="Start the diagnostic" />
      </section>
    );

  const results = JSON.parse(last.resultsJson ?? "[]") as DiagResult[];
  const answers = JSON.parse(last.quizJson ?? "{}") as Record<string, number>;
  const problems = await db.problem.findMany({ where: { id: { in: results.map((r) => r.problemId) } } });
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Problems</h2>
        <ul className="space-y-1">
          {results.map((r) => {
            const p = problems.find((x) => x.id === r.problemId);
            const st = patternStrength(r);
            return (
              <li key={r.problemId} className="flex flex-wrap items-baseline gap-x-3">
                <span className="w-44 text-muted">{r.pattern}</span>
                <a href={p?.leetcodeUrl ?? "#"} target="_blank" rel="noreferrer" className="flex-1 hover:underline">
                  {p?.title}
                </a>
                <span className="text-xs text-muted">
                  {r.result.replace("_", " ").toLowerCase()}
                  {r.minutes != null ? ` · ${r.minutes} min` : ""}
                </span>
                <span className={`text-xs ${st === "WEAK" ? "text-bad" : st === "STRONG" ? "text-accent" : ""}`}>{st.toLowerCase()}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">CS quiz: {Math.round((last.quizScore ?? 0) * 100)}%</h2>
        <ol className="space-y-3">
          {DIAGNOSTIC_QUIZ.map((q, i) => {
            const ok = answers[q.id] === q.answer;
            return (
              <li key={q.id}>
                <p>
                  <span className={`mr-2 text-xs ${ok ? "text-accent" : "text-bad"}`}>{ok ? "✓" : "✗"}</span>
                  <span className="mr-1 font-mono text-xs text-faint">{i + 1}</span>
                  {q.q}
                </p>
                {!ok && (
                  <p className="pl-6 text-xs text-muted">
                    {answers[q.id] !== undefined && <>You said: {q.options[answers[q.id]]}. </>}
                    Answer: <span className="text-ink">{q.options[q.answer]}</span>. {q.why}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/roadmap" className="btn btn-accent">
          See your roadmap
        </Link>
        <StartButton label="Retake (new problems)" />
      </div>
    </div>
  );
}
