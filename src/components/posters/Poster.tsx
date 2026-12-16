"use client";

import { useState } from "react";
import { QUOTES, indicesFor, nextIndex, type Mood } from "@/lib/quotes";
import { useFavourites } from "./favourites";

const PALETTES = ["sage", "dusk", "clay", "ink", "ochre", "plum", "mist"] as const;
const MOTIFS = ["sun", "waves", "hills", "moon", "arcs", "dots", "horizon"] as const;

/** Each quote always gets the same look, so a poster feels like *that* poster. */
export function posterLook(i: number) {
  return { palette: PALETTES[i % PALETTES.length], motif: MOTIFS[(i * 3 + 1) % MOTIFS.length] };
}

type Size = "hero" | "card" | "compact";

const SIZE: Record<Size, { box: string; text: string; motif: string }> = {
  hero: { box: "min-h-56 p-6 sm:min-h-64 sm:p-9", text: "text-2xl leading-snug sm:text-[2rem] sm:leading-tight", motif: "-right-6 -bottom-6 h-52 w-52 sm:h-64 sm:w-64" },
  card: { box: "min-h-60 p-6 sm:aspect-[4/5] sm:min-h-0", text: "text-xl leading-snug", motif: "-right-8 -bottom-8 h-48 w-48" },
  compact: { box: "p-5", text: "text-lg leading-snug", motif: "-right-6 -bottom-8 h-36 w-36" },
};

export function Poster({
  index,
  size = "card",
  mood,
  label,
  shuffle = true,
}: {
  index: number;
  size?: Size;
  /** Limit "another one" to this mood. */
  mood?: Mood;
  /** Small caption at the top, e.g. "Today's poster". */
  label?: string;
  shuffle?: boolean;
}) {
  const [i, setI] = useState(index);
  const [favs, toggle] = useFavourites();
  const [pop, setPop] = useState(0);
  const q = QUOTES[i];
  const look = posterLook(i);
  const s = SIZE[size];
  const saved = favs.has(i);

  return (
    <figure className={`poster poster-${look.palette} flex flex-col ${s.box}`}>
      <Motif kind={look.motif} className={`poster-motif ${s.motif}`} />
      <div className="flex items-center gap-2 text-[11px] tracking-[0.18em] uppercase opacity-70">
        <span>{label ?? `No. ${String(i + 1).padStart(2, "0")}`}</span>
        <span className="flex-1" />
        <button
          type="button"
          className={`poster-btn normal-case tracking-normal ${pop ? "heart-pop" : ""}`}
          key={`h${pop}`}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved posters" : "Save this poster"}
          title={saved ? "Saved" : "Save"}
          onClick={() => {
            toggle(i);
            setPop((p) => p + 1);
          }}
        >
          {saved ? "♥" : "♡"}
        </button>
        {shuffle && (
          <button
            type="button"
            className="poster-btn normal-case tracking-normal"
            aria-label="Another poster"
            title="Another one"
            onClick={() => setI((c) => nextIndex(c, indicesFor(mood), Math.random()))}
          >
            ↻
          </button>
        )}
      </div>
      <blockquote key={i} className="poster-swap my-auto py-4">
        <p className={`poster-text ${s.text}`}>
          <span aria-hidden className="mr-1 opacity-50">“</span>
          {q.text}
          <span aria-hidden className="opacity-50">”</span>
        </p>
        <figcaption className="mt-3 text-sm opacity-80">
          — {q.by}
          {q.source && <span className="opacity-70">, {q.source}</span>}
        </figcaption>
      </blockquote>
    </figure>
  );
}

/** Quiet geometric marks, drawn in the poster's accent. */
export function Motif({ kind, className }: { kind: (typeof MOTIFS)[number]; className?: string }) {
  const common = { className, viewBox: "0 0 200 200", fill: "none", stroke: "currentColor", "aria-hidden": true } as const;
  switch (kind) {
    case "sun":
      return (
        <svg {...common} strokeWidth={1.5} opacity={0.55}>
          <circle cx="110" cy="110" r="48" fill="currentColor" fillOpacity={0.25} />
          {[0, 1, 2, 3, 4].map((k) => <line key={k} x1="20" x2="200" y1={150 + k * 10} y2={150 + k * 10} />)}
        </svg>
      );
    case "waves":
      return (
        <svg {...common} strokeWidth={2} opacity={0.5}>
          {[0, 1, 2, 3, 4].map((k) => <path key={k} d={`M0 ${80 + k * 22} q25 -16 50 0 t50 0 t50 0 t50 0`} />)}
        </svg>
      );
    case "hills":
      return (
        <svg {...common} opacity={0.5}>
          <path d="M0 170 L60 100 L105 140 L150 80 L200 150 L200 200 L0 200Z" fill="currentColor" fillOpacity={0.22} stroke="none" />
          <path d="M0 190 L70 140 L120 175 L200 125" strokeWidth={1.5} />
        </svg>
      );
    case "moon":
      return (
        <svg {...common} opacity={0.6}>
          <path d="M130 40 a60 60 0 1 0 40 105 a48 48 0 1 1 -40 -105Z" fill="currentColor" fillOpacity={0.3} stroke="none" />
          {[[40, 60], [70, 150], [175, 40], [25, 120]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="currentColor" stroke="none" />)}
        </svg>
      );
    case "arcs":
      return (
        <svg {...common} strokeWidth={1.5} opacity={0.5}>
          {[40, 70, 100, 130].map((r) => <circle key={r} cx="200" cy="200" r={r} />)}
        </svg>
      );
    case "dots":
      return (
        <svg {...common} opacity={0.45}>
          {Array.from({ length: 36 }, (_, k) => (
            <circle key={k} cx={30 + (k % 6) * 28} cy={30 + Math.floor(k / 6) * 28} r={2 + ((k * 7) % 5) * 0.6} fill="currentColor" stroke="none" />
          ))}
        </svg>
      );
    default:
      return (
        <svg {...common} strokeWidth={1.5} opacity={0.55}>
          <circle cx="100" cy="120" r="34" />
          <line x1="0" x2="200" y1="120" y2="120" />
          <line x1="40" x2="160" y1="140" y2="140" />
          <line x1="70" x2="130" y1="158" y2="158" />
        </svg>
      );
  }
}
