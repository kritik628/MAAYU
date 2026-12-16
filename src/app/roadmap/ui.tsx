"use client";

import { useTransition } from "react";
import { replanNow, setStepMode } from "./actions";

export function ReplanButton() {
  const [pending, start] = useTransition();
  return (
    <button className="btn" disabled={pending} onClick={() => start(() => replanNow())}>
      {pending ? "Re-planning…" : "Re-plan now"}
    </button>
  );
}

export function StepModeSelect({ stepId, mode }: { stepId: number; mode: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      className="field w-auto py-1 text-xs"
      defaultValue={mode}
      disabled={pending}
      onChange={(e) => start(() => setStepMode(stepId, e.target.value as "NORMAL" | "SKIM"))}
      aria-label="Plan mode for this step"
    >
      <option value="NORMAL">full</option>
      <option value="SKIM">skim (Medium+ only)</option>
    </select>
  );
}
