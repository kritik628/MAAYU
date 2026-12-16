"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "./actions";

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "/";
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label className="block space-y-1">
        <span className="text-sm text-muted">Password</span>
        <input name="password" type="password" autoComplete="current-password" required autoFocus className="field w-full" />
      </label>
      {state?.error && <p className="text-sm text-bad">{state.error}</p>}
      <button className="btn btn-accent w-full" disabled={pending}>
        {pending ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}
