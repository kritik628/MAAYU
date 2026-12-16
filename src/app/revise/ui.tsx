"use client";

import { useEffect, useState, useTransition } from "react";
import type { QueueItem } from "@/lib/revision/queries";
import { recordRevision, startStepTest } from "./actions";

export function useTicker(running: boolean) {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return Math.floor((now - startedAt) / 1000);
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type Phase = "approach" | "code" | "grade";

export function RevisionSession({ item, remaining }: { item: QueueItem; remaining: number }) {
  const [phase, setPhase] = useState<Phase>("approach");
  const [approach, setApproach] = useState("");
  const [approachSec, setApproachSec] = useState(0);
  const [codeStart, setCodeStart] = useState(0);
  const [codeSec, setCodeSec] = useState(0);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<number | null>(null);
  const elapsed = useTicker(phase !== "grade");

  const grade = (result: "RECALLED" | "PARTIAL" | "FORGOT") =>
    start(async () => {
      const r = await recordRevision({ problemId: item.id, result, approachText: approach || undefined, approachSeconds: approachSec, codeSeconds: codeSec });
      setSaved(r.days);
    });

  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-faint">
        <span>
          {item.reason === "due" ? `Due review${item.lastResult ? ` · last time: ${item.lastResult.toLowerCase()}` : ""}` : "Never revised"} · {item.step} ›{" "}
          {item.subStep}
        </span>
        <span>{remaining} in queue</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl">{item.title}</h2>
        <span className="font-mono text-lg text-muted tabular-nums">{mmss(phase === "approach" ? elapsed : phase === "code" ? elapsed - codeStart : approachSec + codeSec)}</span>
      </div>

      {phase === "approach" && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted">No peeking. Write the approach from memory: idea, data structure, complexity, edge cases.</p>
          <textarea
            autoFocus
            rows={6}
            value={approach}
            onChange={(e) => setApproach(e.target.value)}
            placeholder="e.g. Two pointers from both ends; move the smaller height inward… O(n) time, O(1) space. Edge: all equal heights."
            className="field font-mono text-sm"
          />
          <button
            className="btn btn-accent"
            onClick={() => {
              setApproachSec(elapsed);
              setCodeStart(elapsed);
              setPhase("code");
            }}
          >
            Approach written, now code it
          </button>
        </div>
      )}

      {phase === "code" && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="text-muted">Code it on the judge. Approach took {mmss(approachSec)}.</p>
          <div className="flex flex-wrap gap-2">
            {item.leetcodeUrl && <a className="btn" href={item.leetcodeUrl} target="_blank" rel="noreferrer">Open on LeetCode</a>}
            {item.tufUrl && <a className="btn" href={item.tufUrl} target="_blank" rel="noreferrer">TUF practice</a>}
          </div>
          <button
            className="btn btn-accent"
            onClick={() => {
              setCodeSec(elapsed - codeStart);
              setPhase("grade");
            }}
          >
            Done coding
          </button>
        </div>
      )}

      {phase === "grade" && saved === null && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="text-muted">
            Approach {mmss(approachSec)} + code {mmss(codeSec)}. Be honest. This decides when it comes back.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <button className="btn justify-center border-accent" disabled={pending} onClick={() => grade("RECALLED")}>
              Recalled: back in 21d (or next step)
            </button>
            <button className="btn justify-center border-warn" disabled={pending} onClick={() => grade("PARTIAL")}>
              Partial: back in 7d
            </button>
            <button className="btn justify-center border-bad" disabled={pending} onClick={() => grade("FORGOT")}>
              Forgot: back in 3d
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-faint">
            {item.articleUrl && <a href={item.articleUrl} target="_blank" rel="noreferrer" className="hover:underline">Striver article</a>}
            {item.videoUrl && <a href={item.videoUrl} target="_blank" rel="noreferrer" className="hover:underline">video</a>}
          </div>
        </div>
      )}

      {saved !== null && <p className="tick mt-4 text-sm text-accent">Saved. Back in {saved} days. Loading next…</p>}
    </section>
  );
}

export function StepTestButton({ stepId, unseen }: { stepId: number; unseen: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        className="btn btn-accent text-xs"
        disabled={pending || unseen === 0}
        onClick={() =>
          start(async () => {
            const r = await startStepTest(stepId);
            if (r && "error" in r) setErr(r.error ?? "failed");
          })
        }
      >
        {pending ? "Picking problems…" : "Take step test (2–3 unseen, timed)"}
      </button>
      {unseen === 0 && <span className="text-xs text-faint">No unseen problems left in this step.</span>}
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}
