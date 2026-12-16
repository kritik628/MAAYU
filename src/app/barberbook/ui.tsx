"use client";

import { useActionState, useState, useTransition } from "react";
import { addTask, toggleTask, unverifyMilestone, verifyMilestone } from "./actions";

export function TaskRow({ t }: { t: { id: number; title: string; estMinutes: number; done: boolean } }) {
  const [done, setDone] = useState(t.done);
  const [, start] = useTransition();
  return (
    <li className="flex items-start gap-2 py-1">
      <input
        type="checkbox"
        className="mt-1"
        checked={done}
        onChange={(e) => {
          setDone(e.target.checked);
          start(() => toggleTask(t.id, e.target.checked));
        }}
        aria-label={t.title}
      />
      <span className={`flex-1 ${done ? "text-muted line-through" : ""}`}>{t.title}</span>
      <span className="font-mono text-xs text-faint">{t.estMinutes}m</span>
    </li>
  );
}

export function AddTask({ milestoneId }: { milestoneId: number }) {
  const [state, action, pending] = useActionState(addTask.bind(null, milestoneId), {});
  return (
    <form action={action} className="mt-2 flex flex-wrap gap-2">
      <input name="title" placeholder="Add a task" className="field min-w-48 flex-1 py-1 text-sm" required />
      <input name="minutes" type="number" defaultValue={60} min={15} max={240} className="field w-20 py-1 text-sm" aria-label="minutes" />
      <button className="btn text-xs" disabled={pending}>
        add
      </button>
      {state.error && <span className="w-full text-xs text-bad">{state.error}</span>}
    </form>
  );
}

export function VerifyForm({ milestoneId, verified, commit, evidence, note }: { milestoneId: number; verified: boolean; commit: string | null; evidence: string | null; note: string | null }) {
  const [state, action, pending] = useActionState(verifyMilestone.bind(null, milestoneId), {});
  const [, start] = useTransition();
  if (verified)
    return (
      <div className="space-y-1 text-sm">
        <div>
          <a href={commit ?? "#"} target="_blank" rel="noreferrer" className="text-accent hover:underline">
            commit / PR
          </a>
          {" · "}
          <a href={evidence ?? "#"} target="_blank" rel="noreferrer" className="text-accent hover:underline">
            evidence
          </a>
        </div>
        {note && <p className="text-muted">{note}</p>}
        <button className="text-xs text-faint hover:text-bad" onClick={() => start(() => unverifyMilestone(milestoneId))}>
          un-verify
        </button>
      </div>
    );
  return (
    <form action={action} className="space-y-2 text-sm">
      <input name="commit" type="url" defaultValue={commit ?? ""} placeholder="Commit or PR URL" className="field py-1" required />
      <input name="evidence" type="url" defaultValue={evidence ?? ""} placeholder="Evidence URL: test output, load-test result, latency numbers" className="field py-1" required />
      <textarea name="note" defaultValue={note ?? ""} rows={2} placeholder="What the evidence shows (e.g. 30 requests → 1 × 201, 29 × 409)" className="field py-1" />
      <button className="btn btn-accent text-xs" disabled={pending}>
        Mark verified
      </button>
      {state.error && <p className="text-xs text-bad">{state.error}</p>}
    </form>
  );
}
