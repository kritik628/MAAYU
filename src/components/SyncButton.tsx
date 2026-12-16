"use client";

import { useState, useTransition } from "react";
import { syncNow } from "@/app/contests/actions";

export function SyncButton({ lastSync }: { lastSync: string | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string[] | null>(null);
  return (
    <div className="text-sm">
      <button
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await syncNow();
            setMsg([r.leetcode, r.codeforces, r.analysis, ...r.failed].filter(Boolean));
          })
        }
      >
        {pending ? "Syncing LeetCode + Codeforces…" : "Sync now"}
      </button>
      {!msg && lastSync && <span className="ml-2 text-xs text-faint">last sync {lastSync}</span>}
      {msg && (
        <ul className="mt-2 space-y-0.5 text-xs text-muted">
          {msg.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
