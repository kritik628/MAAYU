/**
 * Hand-drawn doodle wallpaper behind every page: a coder's notebook margin.
 * Pure SVG, no images. Sits behind the content (cards keep their solid surface),
 * drifts a little, and hides on small screens where it would crowd things.
 */
import type { ReactNode } from "react";

type Kind =
  | "duck" | "coffee" | "rocket" | "laptop" | "bulb" | "ramen" | "plane" | "tree" | "shades"
  | "cat" | "spark" | "squiggle" | "note" | "planet" | "cactus" | "headphones" | "heart" | "bug";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ART: Record<Kind, ReactNode> = {
  duck: (
    <g {...S}>
      <path d="M18 62c0 14 14 22 32 22s30-8 30-20c0-8-6-12-14-12H52c4-4 6-9 6-14 0-10-8-17-17-17s-16 7-16 17c0 5 2 9 5 12-7 2-12 6-12 12z" fill="currentColor" fillOpacity={0.15} />
      <path d="M57 34l12-2-11 8" />
      <circle cx="44" cy="30" r="2.5" fill="currentColor" />
      <path d="M40 66c6 5 16 5 22 0" />
    </g>
  ),
  coffee: (
    <g {...S}>
      <path d="M22 40h44l-5 40H27z" fill="currentColor" fillOpacity={0.15} />
      <path d="M66 48c10 0 12 14 0 16" />
      <path d="M34 30c-4-6 4-8 0-14M46 30c-4-6 4-8 0-14M58 30c-4-6 4-8 0-14" />
    </g>
  ),
  rocket: (
    <g {...S}>
      <path d="M50 10c14 12 18 32 12 54H38c-6-22-2-42 12-54z" fill="currentColor" fillOpacity={0.15} />
      <circle cx="50" cy="38" r="7" />
      <path d="M38 56l-12 14 14-2M62 56l12 14-14-2" />
      <path d="M44 70c0 8 3 12 6 18 3-6 6-10 6-18" />
    </g>
  ),
  laptop: (
    <g {...S}>
      <rect x="20" y="22" width="60" height="40" rx="4" fill="currentColor" fillOpacity={0.12} />
      <path d="M10 72h80l-6 8H16z" />
      <path d="M40 36l-8 6 8 6M60 36l8 6-8 6M53 33l-6 18" />
    </g>
  ),
  bulb: (
    <g {...S}>
      <path d="M50 18c-14 0-24 10-24 22 0 9 6 14 10 20 2 3 2 6 2 8h24c0-2 0-5 2-8 4-6 10-11 10-20 0-12-10-22-24-22z" fill="currentColor" fillOpacity={0.15} />
      <path d="M40 76h20M42 84h16M50 4v6M18 14l5 5M82 14l-5 5M8 40h6M86 40h6" />
    </g>
  ),
  ramen: (
    <g {...S}>
      <path d="M14 50h72c0 18-16 30-36 30S14 68 14 50z" fill="currentColor" fillOpacity={0.15} />
      <path d="M26 50c4-6 8 6 12 0s8 6 12 0 8 6 12 0 8 6 12 0" />
      <path d="M56 12l18 34M66 10l14 36" />
      <path d="M30 38c-3-5 3-7 0-12M42 38c-3-5 3-7 0-12" />
    </g>
  ),
  plane: (
    <g {...S}>
      <path d="M88 14L12 44l26 8 6 26 12-18 18 14z" fill="currentColor" fillOpacity={0.12} />
      <path d="M38 52l50-38" />
      <path d="M30 80c-6 2-12 0-16 4" strokeDasharray="4 7" />
    </g>
  ),
  tree: (
    <g {...S}>
      <path d="M50 22L30 48M50 22l20 26M30 48l-10 24M30 48l10 24M70 48l10 24" />
      {[[50, 18], [30, 48], [70, 48], [20, 74], [40, 74], [80, 74]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="7" fill="currentColor" fillOpacity={0.15} />
      ))}
    </g>
  ),
  shades: (
    <g {...S}>
      <circle cx="50" cy="50" r="36" fill="currentColor" fillOpacity={0.12} />
      <path d="M22 42h56M24 42c0 10 4 14 11 14s10-4 10-14M55 42c0 10 3 14 10 14s11-4 11-14" fill="currentColor" fillOpacity={0.3} />
      <path d="M36 68c8 6 20 6 28-2" />
    </g>
  ),
  cat: (
    <g {...S}>
      <path d="M20 40L22 14l18 14h20l18-14 2 26c4 6 6 12 6 18 0 16-16 26-36 26S14 74 14 58c0-6 2-12 6-18z" fill="currentColor" fillOpacity={0.15} />
      <path d="M36 52v4M64 52v4M46 64l4 3 4-3M6 60l20-2M6 70l20-6M94 60l-20-2M94 70l-20-6" />
    </g>
  ),
  spark: (
    <g {...S}>
      <path d="M50 10c3 24 16 37 40 40-24 3-37 16-40 40-3-24-16-37-40-40 24-3 37-16 40-40z" fill="currentColor" fillOpacity={0.25} />
    </g>
  ),
  squiggle: (
    <g {...S}>
      <path d="M8 60c10-30 20 30 30 0s20 30 30 0 16 24 24 6" />
    </g>
  ),
  note: (
    <g {...S}>
      <path d="M16 16h68v52L64 86H16z" fill="currentColor" fillOpacity={0.15} />
      <path d="M64 86V68h20" />
      <text x="24" y="54" fill="currentColor" stroke="none" style={{ font: "700 26px var(--font-hand), cursive" }}>AC ✓</text>
    </g>
  ),
  planet: (
    <g {...S}>
      <circle cx="50" cy="50" r="22" fill="currentColor" fillOpacity={0.15} />
      <path d="M14 62c-8 10 6 14 36 4s46-26 36-34c-4-3-12-2-22 1" />
      <circle cx="84" cy="16" r="2" fill="currentColor" />
      <circle cx="16" cy="24" r="2" fill="currentColor" />
    </g>
  ),
  cactus: (
    <g {...S}>
      <path d="M42 70V24c0-10 16-10 16 0v46" fill="currentColor" fillOpacity={0.15} />
      <path d="M42 48H32c-6 0-8-4-8-10v-8M58 40h10c6 0 8-4 8-10v-6" />
      <path d="M28 70h44l-6 18H34z" />
    </g>
  ),
  headphones: (
    <g {...S}>
      <path d="M20 58V48a30 30 0 0 1 60 0v10" />
      <rect x="14" y="56" width="14" height="24" rx="5" fill="currentColor" fillOpacity={0.2} />
      <rect x="72" y="56" width="14" height="24" rx="5" fill="currentColor" fillOpacity={0.2} />
      <path d="M88 22l4-6M94 30l6-2" />
    </g>
  ),
  heart: (
    <g {...S}>
      <path d="M50 80C20 60 14 44 22 32c8-11 22-8 28 4 6-12 20-15 28-4 8 12 2 28-28 48z" fill="currentColor" fillOpacity={0.2} />
    </g>
  ),
  bug: (
    <g {...S}>
      <ellipse cx="50" cy="56" rx="18" ry="24" fill="currentColor" fillOpacity={0.15} />
      <path d="M50 34v46M32 48H20M32 60H18M34 72l-10 8M68 48h12M68 60h14M66 72l10 8M42 30l-6-10M58 30l6-10" />
      <path d="M8 90L92 10" strokeWidth={4} />
    </g>
  ),
};

/** Scribbled words, in a handwriting face. */
const WORDS = ["LGTM!", "O(log n)", "it works?!", "chai > sleep", "dp[i][j] 🤯", "git push 🚀", "AC in 1 try", "while(alive) code();"];

type Item = { kind: Kind | { word: string }; left: string; top: string; size: number; rot: number; color: number; phone?: boolean };

// Hand-placed so nothing sits dead-center; edges and gutters get the drawings.
const ITEMS: Item[] = [
  { kind: "duck", left: "3%", top: "12%", size: 86, rot: -12, color: 3, phone: true },
  { kind: "rocket", left: "88%", top: "8%", size: 92, rot: 18, color: 1 },
  { kind: "coffee", left: "91%", top: "38%", size: 78, rot: 8, color: 5, phone: true },
  { kind: "laptop", left: "2%", top: "44%", size: 92, rot: -6, color: 2 },
  { kind: "bulb", left: "6%", top: "76%", size: 74, rot: 10, color: 3 },
  { kind: "ramen", left: "86%", top: "70%", size: 96, rot: -8, color: 1, phone: true },
  { kind: "plane", left: "74%", top: "18%", size: 70, rot: -4, color: 4 },
  { kind: "tree", left: "14%", top: "28%", size: 64, rot: 6, color: 2 },
  { kind: "shades", left: "80%", top: "52%", size: 70, rot: 12, color: 3 },
  { kind: "cat", left: "12%", top: "60%", size: 80, rot: -10, color: 4, phone: true },
  { kind: "spark", left: "24%", top: "8%", size: 36, rot: 0, color: 3 },
  { kind: "spark", left: "70%", top: "86%", size: 30, rot: 20, color: 1 },
  { kind: "spark", left: "94%", top: "24%", size: 26, rot: 10, color: 2 },
  { kind: "squiggle", left: "60%", top: "4%", size: 90, rot: 4, color: 2 },
  { kind: "note", left: "1%", top: "63%", size: 70, rot: -10, color: 3 },
  { kind: "planet", left: "20%", top: "86%", size: 82, rot: -14, color: 5 },
  { kind: "cactus", left: "78%", top: "36%", size: 60, rot: 4, color: 2 },
  { kind: "headphones", left: "4%", top: "28%", size: 60, rot: 14, color: 1 },
  { kind: "heart", left: "36%", top: "92%", size: 40, rot: -12, color: 1 },
  { kind: "bug", left: "52%", top: "88%", size: 54, rot: 8, color: 4 },
  { kind: { word: WORDS[0] }, left: "18%", top: "18%", size: 0, rot: -8, color: 2 },
  { kind: { word: WORDS[1] }, left: "76%", top: "62%", size: 0, rot: 6, color: 5 },
  { kind: { word: WORDS[2] }, left: "8%", top: "92%", size: 0, rot: 4, color: 3 },
  { kind: { word: WORDS[3] }, left: "84%", top: "28%", size: 0, rot: -6, color: 1 },
  { kind: { word: WORDS[4] }, left: "10%", top: "52%", size: 0, rot: 8, color: 4 },
  { kind: { word: WORDS[5] }, left: "64%", top: "94%", size: 0, rot: -4, color: 2 },
  { kind: { word: WORDS[6] }, left: "40%", top: "3%", size: 0, rot: 3, color: 5 },
  { kind: { word: WORDS[7] }, left: "82%", top: "80%", size: 0, rot: -3, color: 4 },
];

export function Doodles() {
  return (
    <div aria-hidden className="doodles pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {ITEMS.map((it, i) => {
        const style = {
          left: it.left,
          top: it.top,
          color: `var(--d${it.color})`,
          ["--r" as string]: `${it.rot}deg`,
          animationDuration: `${9 + (i % 5) * 2}s`,
          animationDelay: `${-(i * 1.3) % 9}s`,
        };
        const cls = `doodle ${it.phone ? "" : "doodle-wide"}`;
        if (typeof it.kind === "object") {
          return (
            <span key={i} className={`${cls} doodle-word`} style={style}>
              {it.kind.word}
            </span>
          );
        }
        return (
          <svg key={i} className={cls} style={{ ...style, width: it.size, height: it.size }} viewBox="0 0 100 100">
            {ART[it.kind]}
          </svg>
        );
      })}
    </div>
  );
}
