"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "./actions";

const ERRORS: Record<string, string> = {
  "not-allowed": "That Google account isn't allowed here. Use the one this copy belongs to.",
  unverified: "That Google account's email isn't verified.",
  cancelled: "Sign-in was cancelled.",
  expired: "That sign-in took too long or was opened in another browser. Try again.",
  google: "Couldn't reach Google. Check your connection and try again.",
  invalid: "Google's answer didn't check out. Try again.",
  off: "Google sign-in isn't set up on this copy.",
};

export function LoginForm({ google, password }: { google: boolean; password: boolean }) {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const error = ERRORS[params.get("error") ?? ""];
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <div className="space-y-5">
      {error && <p className="rounded-lg border border-bad/40 px-3 py-2 text-sm text-bad">{error}</p>}
      {google && (
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="btn btn-accent w-full justify-center py-2.5">
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
            <path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3zM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22zM6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14zM12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.4 3-4.1 5.6-4.1z" />
          </svg>
          Continue with Google
        </a>
      )}
      {google && password && <p className="text-center text-xs text-faint">or</p>}
      {password && (
        <form action={action} className="space-y-3">
          <input type="hidden" name="next" value={next} />
          <label className="block space-y-1">
            <span className="text-sm text-muted">App password</span>
            <input name="password" type="password" autoComplete="current-password" required autoFocus={!google} className="field w-full" />
          </label>
          {state?.error && <p className="text-sm text-bad">{state.error}</p>}
          <button className="btn w-full justify-center" disabled={pending}>
            {pending ? "Checking…" : "Unlock"}
          </button>
        </form>
      )}
      {!google && !password && <p className="text-center text-sm text-muted">Sign-in is off on this copy. Everything is open.</p>}
    </div>
  );
}
