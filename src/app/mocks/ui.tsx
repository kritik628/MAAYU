"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { deleteMock, saveHumanMock, setFollowUpDone, startMock } from "./actions";
import { DIM_LABEL, MOCK_KINDS, type Dim, type MockKind } from "@/lib/mocks/core";

export function StartMockButton({ kind, companyId, label = "Start", accent }: { kind: MockKind; companyId?: number | null; label?: string; accent?: boolean }) {
  const [pending, go] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={`btn text-sm ${accent ? "btn-accent" : ""}`} disabled={pending} onClick={() => go(async () => setErr((await startMock(kind, companyId ?? null))?.error ?? null))}>
        {pending ? "Setting up…" : label}
      </button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </span>
  );
}

/** Rounds grid with an optional company to tailor to. */
export function RoundPicker({ companies, last }: { companies: { id: number; name: string }[]; last: Partial<Record<MockKind, { score: number | null; date: string }>> }) {
  const [companyId, setCompanyId] = useState<number | null>(null);
  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Tailor to a company
        <select className="field py-1 text-sm" value={companyId ?? ""} onChange={(e) => setCompanyId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">General</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </label>
      <ul className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(MOCK_KINDS) as MockKind[]).map((k) => (
          <li key={k} className="flex flex-col gap-2 rounded-lg border border-line p-3">
            <div className="flex items-baseline gap-2">
              <span className="flex-1 font-medium">{MOCK_KINDS[k].label}</span>
              <span className="text-xs text-faint">{MOCK_KINDS[k].minutes} min</span>
            </div>
            <p className="flex-1 text-xs text-muted">{MOCK_KINDS[k].blurb}</p>
            <div className="flex items-center gap-2">
              <StartMockButton kind={k} companyId={companyId} />
              <span className="text-xs text-faint">{last[k] ? `last: ${last[k]!.score == null ? "—" : `${Math.round(last[k]!.score! * 100)}%`} · ${last[k]!.date}` : "not done yet"}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HumanMockForm({ companies, today }: { companies: { id: number; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState(saveHumanMock, {});
  const [kind, setKind] = useState<MockKind>("DSA");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3 text-sm">
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="space-y-1">
          <span className="text-xs text-faint">Round</span>
          <select name="kind" className="field w-full" value={kind} onChange={(e) => setKind(e.target.value as MockKind)}>
            {(Object.keys(MOCK_KINDS) as MockKind[]).map((k) => (
              <option key={k} value={k}>{MOCK_KINDS[k].label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">With</span>
          <input name="interviewer" className="field w-full" placeholder="a senior, friend, peer platform…" maxLength={100} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">Company (optional)</span>
          <select name="companyId" className="field w-full" defaultValue="">
            <option value="">—</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-faint">Date</span>
          <input name="date" type="date" className="field w-full" defaultValue={today} max={today} />
        </label>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-4">
        <legend className="mb-1 text-xs text-faint">Scores 1–5 (what they told you; leave blank if not tested)</legend>
        {(MOCK_KINDS[kind].dims.concat((["problemSolving", "communication", "codeQuality", "csDepth"] as Dim[]).filter((d) => !MOCK_KINDS[kind].dims.includes(d)))).map((d) => (
          <label key={d} className="space-y-1">
            <span className={`text-xs ${MOCK_KINDS[kind].dims.includes(d) ? "text-muted" : "text-faint"}`}>{DIM_LABEL[d]}</span>
            <input name={d} type="number" min={1} max={5} className="field w-full" />
          </label>
        ))}
      </fieldset>
      <textarea name="notes" className="field w-full" rows={3} maxLength={4000} placeholder="Their feedback, what you'd do differently…" />
      <input name="followUp" className="field w-full" maxLength={200} placeholder="One follow-up task for your plan (optional), e.g. 'Practise explaining complexity out loud: 3 problems'" />
      <div className="flex items-center gap-3">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Saving…" : "Log mock"}</button>
        {state.error && <span className="text-bad">{state.error}</span>}
        {state.ok && <span className="text-accent">Logged.</span>}
      </div>
    </form>
  );
}

export function FollowUpToggle({ id, done }: { id: number; done: boolean }) {
  const [pending, go] = useTransition();
  return <input type="checkbox" className="tick" aria-label="Done" checked={done} disabled={pending} onChange={(e) => go(() => setFollowUpDone(id, e.target.checked))} />;
}

export function DeleteMock({ id }: { id: number }) {
  const [pending, go] = useTransition();
  return (
    <button type="button" className="text-xs text-faint hover:text-bad" disabled={pending} onClick={() => confirm("Delete this mock and its scorecard permanently?") && go(() => deleteMock(id))}>
      delete mock
    </button>
  );
}
