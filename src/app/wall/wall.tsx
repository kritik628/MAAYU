"use client";

import { useState } from "react";
import { QUOTES, type Mood } from "@/lib/quotes";
import { Poster } from "@/components/posters/Poster";
import { useFavourites } from "@/components/posters/favourites";

const FILTERS: { key: "all" | "saved" | Mood; label: string }[] = [
  { key: "all", label: "All" },
  { key: "saved", label: "♥ Saved" },
  { key: "push", label: "Keep going" },
  { key: "calm", label: "Slow down" },
  { key: "craft", label: "Craft" },
];

export function Wall() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [favs] = useFavourites();
  const shown = QUOTES.map((q, i) => ({ q, i })).filter(({ q, i }) => (filter === "all" ? true : filter === "saved" ? favs.has(i) : q.mood === filter));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${filter === f.key ? "border-accent bg-surface-2 text-ink" : "border-line text-muted hover:text-ink"}`}
          >
            {f.label}
            {f.key === "saved" && favs.size > 0 && <span className="ml-1 text-faint">{favs.size}</span>}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">Nothing saved yet. Tap ♡ on any poster to keep it here.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ i }) => (
            <div key={i} className="transition-transform duration-300 hover:-translate-y-1">
              <Poster index={i} size="card" shuffle={false} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
