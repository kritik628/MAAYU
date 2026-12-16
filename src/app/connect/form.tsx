"use client";

import { useActionState } from "react";
import { connectGemini, disconnectGemini, type ConnectState } from "./actions";

export function ConnectForm({ connected, hint }: { connected: boolean; hint: string | null }) {
  const [state, action, pending] = useActionState<ConnectState, FormData>(connectGemini, null);
  return (
    <div className="space-y-4">
      {connected && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 p-3 text-sm">
          <span>
            <span className="text-accent">● Connected</span> to Gemini{hint ? ` (key ending ${hint})` : ""}.
          </span>
          <form action={disconnectGemini}>
            <button className="btn text-xs">Disconnect</button>
          </form>
        </div>
      )}
      <form action={action} className="space-y-2">
        <label className="block text-sm text-muted" htmlFor="key">
          {connected ? "Replace with a new key" : "Paste your Gemini API key"}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="key"
            name="key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="AIza…"
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-sm"
            required
          />
          <button className="btn btn-accent" disabled={pending}>
            {pending ? "Testing…" : "Test & connect"}
          </button>
        </div>
        {state && <p className={`text-sm ${state.ok ? "text-accent" : "text-bad"}`} role="status">{state.message}</p>}
      </form>
    </div>
  );
}
