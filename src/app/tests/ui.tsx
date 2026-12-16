"use client";

import { useState, useTransition } from "react";
import { startMixed, startOa, startQuiz } from "./actions";
import { startStepTest } from "../revise/actions";
import { startMock } from "../mocks/actions";
import Link from "next/link";
import type { CalendarEvent } from "@/lib/tests/calendar";

export function StartButton({ start: s, label = "Start", accent }: { start: CalendarEvent["start"]; label?: string; accent?: boolean }) {
  const [pending, go] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  if (s.type === "link")
    return (
      <Link href={s.href} className={`btn text-sm ${accent ? "btn-accent" : ""}`}>
        {s.label}
      </Link>
    );
  const run = () =>
    go(async () => {
      let r: { error?: string } | undefined;
      if (s.type === "quiz") r = await startQuiz(s.subject);
      else if (s.type === "mixed") r = await startMixed();
      else if (s.type === "oa") r = await startOa(s.oa);
      else if (s.type === "mock") r = await startMock(s.kind, s.companyId);
      else if (s.type === "step") r = await startStepTest(s.stepId);
      setErr(r?.error ?? null);
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={`btn text-sm ${accent ? "btn-accent" : ""}`} disabled={pending} onClick={run}>
        {pending ? "Preparing…" : label}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </span>
  );
}
