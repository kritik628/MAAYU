"use client";

import { useActionState, useState, useTransition } from "react";
import { COMPANY_TIER, COMPANY_TIER_LABEL } from "@/lib/enums";
import { deleteTarget, saveProfile, saveTarget } from "./actions";

type P = {
  name: string;
  college: string;
  degree: string;
  cgpa: number | null;
  gradYear: number | null;
  placementSeasonStart: string;
  primaryGoal: string;
  language: string;
  dsaLevel: string;
  leetcodeHandle: string | null;
  codeforcesHandle: string | null;
  strengths: string;
  weakTopics: string;
  biggestProblem: string | null;
  notes: string | null;
  dailyHoursDefault: number;
};

function F({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}

export function ProfileForm({ p, daysLeft }: { p: P; daysLeft: number }) {
  const [state, action, pending] = useActionState(saveProfile, null);
  return (
    <form action={action} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">You</h2>
        <span className="text-sm text-muted">{daysLeft > 0 ? `${daysLeft} days to placement season` : "Placement season has started"}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Name"><input name="name" defaultValue={p.name} className="field" /></F>
        <F label="College"><input name="college" defaultValue={p.college} className="field" /></F>
        <F label="Degree"><input name="degree" defaultValue={p.degree} className="field" /></F>
        <F label="Graduation year"><input name="gradYear" type="number" defaultValue={p.gradYear ?? ""} className="field" /></F>
        <F label="CGPA (for company eligibility)"><input name="cgpa" type="number" step="0.01" min="0" max="10" defaultValue={p.cgpa ?? ""} className="field" /></F>
        <F label="Placement season starts"><input name="placementSeasonStart" type="date" defaultValue={p.placementSeasonStart} className="field" /></F>
        <F label="Hours/day you can usually give"><input name="dailyHoursDefault" type="number" step="0.5" defaultValue={p.dailyHoursDefault} className="field" /></F>
        <F label="Goal" wide><textarea name="primaryGoal" rows={2} defaultValue={p.primaryGoal} className="field" /></F>
        <F label="Language"><input name="language" defaultValue={p.language} className="field" /></F>
        <F label="DSA level"><input name="dsaLevel" defaultValue={p.dsaLevel} className="field" /></F>
        <F label="LeetCode handle"><input name="leetcodeHandle" defaultValue={p.leetcodeHandle ?? ""} className="field font-mono" /></F>
        <F label="Codeforces handle"><input name="codeforcesHandle" defaultValue={p.codeforcesHandle ?? ""} placeholder="add yours for CF sync" className="field font-mono" /></F>
        <F label="Strong topics (comma-separated)" wide><input name="strengths" defaultValue={p.strengths} className="field" /></F>
        <F label="Weak topics (comma-separated)" wide><input name="weakTopics" defaultValue={p.weakTopics} className="field" /></F>
        <F label="Biggest problem" wide><textarea name="biggestProblem" rows={2} defaultValue={p.biggestProblem ?? ""} className="field" /></F>
        <F label="Notes for the mentor" wide><textarea name="notes" rows={2} defaultValue={p.notes ?? ""} className="field" /></F>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn btn-accent" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
        {state && "ok" in state && <span key={state.savedAt} className="tick text-sm text-accent">Saved ✓</span>}
        {state && "error" in state && <span className="text-sm text-bad">{state.error}</span>}
      </div>
    </form>
  );
}

export type TargetView = {
  id: number;
  name: string;
  tier: string;
  avgCtcLpa: number | null;
  cgpaCutoff: number | null;
  status: string;
  isPrimary: boolean;
};

const STATUSES = ["NOT_APPLIED", "APPLIED", "OA", "INTERVIEW", "OFFER", "REJECTED"] as const;

export function Targets({ rows }: { rows: TargetView[] }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="font-medium">Target companies</h2>
      <p className="text-sm text-muted">DTU 2027 average CTC (LPA). Eligibility and OA patterns get filled in Phase 6.</p>
      {COMPANY_TIER.map((tier) => {
        const list = rows.filter((r) => r.tier === tier);
        if (!list.length) return null;
        return (
          <div key={tier} className="mt-4">
            <h3 className="text-xs font-medium tracking-wide text-faint uppercase">{COMPANY_TIER_LABEL[tier]}</h3>
            <div className="mt-1 divide-y divide-line">
              {list.map((r) => (
                <TargetRow key={r.id} r={r} />
              ))}
            </div>
          </div>
        );
      })}
      <AddTarget />
    </section>
  );
}

function TargetRow({ r }: { r: TargetView }) {
  const [busy, start] = useTransition();
  const save = (patch: Partial<TargetView>) => {
    const v = { ...r, ...patch };
    start(() =>
      saveTarget(r.id, {
        name: v.name,
        tier: v.tier as (typeof COMPANY_TIER)[number],
        avgCtcLpa: v.avgCtcLpa ?? "",
        cgpaCutoff: v.cgpaCutoff ?? "",
        status: v.status as (typeof STATUSES)[number],
      }),
    );
  };
  return (
    <div className={`grid grid-cols-[1fr_auto] items-center gap-2 py-2 text-sm sm:grid-cols-[1fr_5rem_5rem_8rem_auto] ${busy ? "opacity-60" : ""}`}>
      <span>
        {r.name} {r.isPrimary && <span className="ml-1 text-xs text-accent">primary</span>}
      </span>
      <span className="font-mono text-xs text-muted sm:hidden">{r.avgCtcLpa ?? "—"} LPA</span>
      <input
        aria-label="Average CTC (LPA)"
        className="field hidden py-1 text-xs sm:block"
        defaultValue={r.avgCtcLpa ?? ""}
        placeholder="LPA"
        onBlur={(e) => {
          const v = e.target.value === "" ? null : Number(e.target.value);
          if (v !== r.avgCtcLpa) save({ avgCtcLpa: v });
        }}
      />
      <input
        aria-label="CGPA cutoff"
        className="field hidden py-1 text-xs sm:block"
        defaultValue={r.cgpaCutoff ?? ""}
        placeholder="CGPA"
        onBlur={(e) => {
          const v = e.target.value === "" ? null : Number(e.target.value);
          if (v !== r.cgpaCutoff) save({ cgpaCutoff: v });
        }}
      />
      <select className="field col-span-1 py-1 text-xs" value={r.status} onChange={(e) => save({ status: e.target.value })}>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace("_", " ").toLowerCase()}
          </option>
        ))}
      </select>
      <button
        className="text-xs text-faint hover:text-bad"
        onClick={() => confirm(`Remove ${r.name}?`) && start(() => deleteTarget(r.id))}
      >
        remove
      </button>
    </div>
  );
}

function AddTarget() {
  const [name, setName] = useState("");
  const [tier, setTier] = useState<(typeof COMPANY_TIER)[number]>("PRODUCT");
  const [ctc, setCtc] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="mt-4 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        start(async () => {
          await saveTarget(null, { name, tier, avgCtcLpa: ctc, cgpaCutoff: "", status: "NOT_APPLIED" });
          setName("");
          setCtc("");
        });
      }}
    >
      <input className="field max-w-[12rem]" placeholder="Company" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="field w-auto" value={tier} onChange={(e) => setTier(e.target.value as typeof tier)}>
        {COMPANY_TIER.map((t) => (
          <option key={t} value={t}>{COMPANY_TIER_LABEL[t]}</option>
        ))}
      </select>
      <input className="field w-24" placeholder="LPA" value={ctc} onChange={(e) => setCtc(e.target.value)} />
      <button className="btn" disabled={busy}>Add company</button>
    </form>
  );
}
