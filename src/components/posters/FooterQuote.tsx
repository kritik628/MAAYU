"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { QUOTES, istDayNumber, nextIndex } from "@/lib/quotes";

const noop = () => () => {};
const ALL = QUOTES.map((_, i) => i);
// Today and the wall already show posters; the Quiet room, focus mode and mock rooms are full-screen.
const SKIP = new Set(["/", "/wall", "/login", "/calm"]);
const SKIP_PREFIX = ["/focus/", "/mocks/"];

/** One quiet line at the foot of each page: a different quote per page per day. */
export function FooterQuote() {
  const path = usePathname();
  // Client-only (the day is read in the browser), so prerendered pages stay deterministic.
  const day = useSyncExternalStore(noop, () => istDayNumber(Date.now()), () => null);
  const [picked, setPicked] = useState<number | null>(null);
  if (day === null || SKIP.has(path) || SKIP_PREFIX.some((p) => path.startsWith(p))) return null;
  let h = day;
  for (const c of path) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const i = picked ?? h % QUOTES.length;
  const q = QUOTES[i];
  return (
    <footer className="mx-auto max-w-4xl px-4 pb-10 sm:px-6">
      <div className="flex items-start justify-center gap-3 border-t border-line pt-6 text-center">
        <p key={i} className="poster-swap max-w-xl font-serif text-[0.95rem] text-muted italic">
          “{q.text}” <span className="not-italic text-faint">— {q.by}</span>
        </p>
        <button type="button" onClick={() => setPicked(nextIndex(i, ALL, Math.random()))} className="text-faint hover:text-ink" aria-label="Another quote" title="Another quote">
          ↻
        </button>
      </div>
    </footer>
  );
}
