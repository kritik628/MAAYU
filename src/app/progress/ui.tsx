"use client";

import { useState, useTransition } from "react";
import { askSenior, requestWeeklyReview } from "./actions";

export function AskSenior({ enabled, hasTake }: { enabled: boolean; hasTake: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  if (!enabled)
    return <p className="text-xs text-faint">AI is off. Add ANTHROPIC_API_KEY or GEMINI_API_KEY to .env and restart to get Senior&apos;s honest analysis of these numbers.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        className="btn btn-accent"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await askSenior();
            setErr("error" in r ? r.error : null);
          })
        }
      >
        {pending ? "Senior is reading your numbers… (up to a minute)" : hasTake ? "Re-analyse me" : "Analyse me"}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}

export function WeeklyButton({ enabled, has }: { enabled: boolean; has: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  if (!enabled) return <p className="text-xs text-faint">Needs an AI key (ANTHROPIC_API_KEY or GEMINI_API_KEY).</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn" disabled={pending} onClick={() => start(async () => { const r = await requestWeeklyReview(); setErr("error" in r ? r.error : null); })}>
        {pending ? "Re-planning and reviewing the week… (up to a minute)" : has ? "Redo this week's review" : "Run this week's review"}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}
