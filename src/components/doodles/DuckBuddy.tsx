"use client";

import { useEffect, useRef, useState } from "react";

const LINES = [
  "Quack. Have you tried console.log?",
  "Bhai, edge case: empty array. Socha?",
  "Explain it to me. I'm a duck. I won't judge.",
  "TLE? Your loop is doing cardio.",
  "Paani piyo. Phir DP.",
  "It's not a bug, it's a feature. (It's a bug.)",
  "Recursion: see recursion.",
  "Off-by-one errors are the 2nd hardest thing. Or the 1st.",
  "Commit early, commit often, commit to chai.",
  "Compiled first try? Suspicious. Run the tests.",
  "Your brain debugs while you sleep. Let it.",
  "Interviewers also got WA once. Probably.",
  "Ek aur problem? Main yahin hoon. 🦆",
  "Draw the tree. Seriously. Draw it.",
  "Hashmap solves 40% of life's problems.",
];

/** A rubber duck in the corner. Tap for a line; it waddles a bit. */
export function DuckBuddy() {
  const [line, setLine] = useState<string | null>(null);
  const [squish, setSquish] = useState(0);
  const last = useRef(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function quack() {
    let i = Math.floor(Math.random() * LINES.length);
    if (i === last.current) i = (i + 1) % LINES.length;
    last.current = i;
    setLine(LINES[i]);
    setSquish((s) => s + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setLine(null), 4500);
  }

  return (
    <div className="duck-buddy fixed right-3 bottom-3 z-40 flex items-end gap-2 sm:right-5 sm:bottom-5 print:hidden">
      {line && (
        <p key={squish} role="status" className="duck-bubble max-w-[14rem] rounded-2xl rounded-br-sm border border-line bg-surface px-3 py-2 text-sm text-ink shadow-lg">
          {line}
        </p>
      )}
      <button type="button" onClick={quack} aria-label="Rubber duck: tap for a tip" title="Quack" className="duck-btn" key={`d${squish}`}>
        <svg viewBox="0 0 100 100" className="h-12 w-12 sm:h-14 sm:w-14" aria-hidden>
          <path d="M16 62c0 15 15 24 34 24s32-9 32-21c0-9-7-13-15-13H53c4-4 6-9 6-14 0-11-8-18-18-18s-17 7-17 18c0 5 2 9 5 13-8 2-13 6-13 11z" fill="#ffd166" stroke="#3a2a10" strokeWidth={3} strokeLinejoin="round" />
          <path d="M58 33l14-2-12 9z" fill="#ff8c42" stroke="#3a2a10" strokeWidth={3} strokeLinejoin="round" />
          <circle cx="45" cy="30" r="3" fill="#3a2a10" />
          <path d="M36 64c7 6 18 6 25 0" fill="none" stroke="#3a2a10" strokeWidth={3} strokeLinecap="round" />
          <path d="M30 22c2-4 8-6 12-4" fill="none" stroke="#3a2a10" strokeWidth={2.5} strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
