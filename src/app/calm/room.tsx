"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AMBIENT_LABEL, AmbientPlayer, type Ambient } from "@/lib/focus/ambient";
import { indicesFor, nextIndex } from "@/lib/quotes";
import { Poster } from "@/components/posters/Poster";

type Step = { kind: "in" | "hold" | "out"; s: number };
const PATTERNS: Record<string, { label: string; hint: string; steps: Step[] }> = {
  calm: { label: "Calm 4·6", hint: "Longer out-breath. Slows the heart.", steps: [{ kind: "in", s: 4 }, { kind: "out", s: 6 }] },
  box: { label: "Box 4·4·4·4", hint: "Steady and even. Good before a mock.", steps: [{ kind: "in", s: 4 }, { kind: "hold", s: 4 }, { kind: "out", s: 4 }, { kind: "hold", s: 4 }] },
  sleep: { label: "4·7·8", hint: "For winding down at night.", steps: [{ kind: "in", s: 4 }, { kind: "hold", s: 7 }, { kind: "out", s: 8 }] },
};
const WORD = { in: "Breathe in", hold: "Hold", out: "Breathe out" } as const;
const MIN = 0.55;

/** Where in the pattern we are after `sec` seconds: phase, seconds left, circle scale. */
export function breathAt(steps: Step[], sec: number) {
  const cycle = steps.reduce((a, s) => a + s.s, 0);
  let t = ((sec % cycle) + cycle) % cycle;
  for (let k = 0; k < steps.length; k++) {
    const st = steps[k];
    if (t < st.s) {
      const f = t / st.s;
      const e = 0.5 - 0.5 * Math.cos(Math.PI * f); // ease in-out
      const prev = steps[(k - 1 + steps.length) % steps.length].kind;
      const scale = st.kind === "in" ? MIN + (1 - MIN) * e : st.kind === "out" ? 1 - (1 - MIN) * e : prev === "in" ? 1 : MIN;
      return { kind: st.kind, left: Math.ceil(st.s - t), scale, cycles: Math.floor(sec / cycle) };
    }
    t -= st.s;
  }
  return { kind: steps[0].kind, left: steps[0].s, scale: MIN, cycles: 0 };
}

const CALM = indicesFor("calm");
const MOTES = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  size: 2 + ((i * 13) % 4),
  dur: 16 + ((i * 7) % 18),
  delay: -((i * 3.7) % 24),
  dx: `${(i % 2 ? 1 : -1) * (10 + ((i * 11) % 50))}px`,
  o: 0.25 + ((i * 17) % 5) / 10,
}));
const DROPS = Array.from({ length: 60 }, (_, i) => ({ left: `${(i * 53 + 7) % 100}%`, dur: 0.55 + ((i * 7) % 6) / 10, delay: -((i * 0.137) % 1.2) }));

export function QuietRoom() {
  const [pattern, setPattern] = useState<keyof typeof PATTERNS>("calm");
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [sound, setSound] = useState<Ambient | null>(null);
  const [volume, setVolume] = useState(0.5);
  const [posterIdx, setPosterIdx] = useState(CALM[0]);
  const [mins, setMins] = useState(0);
  const [text, setText] = useState("");
  const [releasing, setReleasing] = useState(false);
  const [released, setReleased] = useState(0);
  const player = useRef<AmbientPlayer | null>(null);
  const arrived = useRef(0);

  // Breathing clock (only while running).
  useEffect(() => {
    if (start === null) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [start]);

  // Time here, and a new calm poster every 40 s.
  useEffect(() => {
    arrived.current = Date.now();
    const a = setInterval(() => setMins(Math.floor((Date.now() - arrived.current) / 60000)), 15000);
    const b = setInterval(() => setPosterIdx((c) => nextIndex(c, CALM, Math.random())), 40000);
    return () => {
      clearInterval(a);
      clearInterval(b);
      player.current?.close();
    };
  }, []);

  const steps = PATTERNS[pattern].steps;
  const b = start === null ? null : breathAt(steps, Math.max(0, now - start) / 1000);

  function toggleBreath() {
    if (start === null) {
      const t = Date.now();
      setStart(t);
      setNow(t);
    } else setStart(null);
  }

  function chooseSound(s: Ambient | null) {
    setSound(s);
    player.current ??= new AmbientPlayer();
    if (s) player.current.play(s, volume);
    else player.current.stop();
  }

  function letGo() {
    if (!text.trim() || releasing) return;
    setReleasing(true);
    setTimeout(() => {
      setText("");
      setReleasing(false);
      setReleased((n) => n + 1);
    }, 2400);
  }

  return (
    <div className="calm-sky fixed inset-0 z-50 overflow-y-auto">
      {/* Scene: drifting light, and rain when the rain sound is on. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        {MOTES.map((m, i) => (
          <span
            key={i}
            className="mote"
            style={{ left: m.left, width: m.size, height: m.size, animationDuration: `${m.dur}s`, animationDelay: `${m.delay}s`, ["--dx" as string]: m.dx, ["--o" as string]: m.o }}
          />
        ))}
        {sound === "rain" &&
          DROPS.map((d, i) => <span key={i} className="raindrop" style={{ left: d.left, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-3xl flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 text-sm">
          <Link href="/" className="calm-muted hover:opacity-100">← Back</Link>
          <span className="flex-1" />
          <span className="calm-muted text-xs">{mins > 0 ? `here for ${mins} min` : "take your time"}</span>
        </div>

        <header className="mt-8 text-center">
          <h1 className="font-serif text-3xl sm:text-4xl">Quiet room</h1>
          <p className="calm-muted mt-1 text-sm">No plan, no numbers. Just breathe for a bit.</p>
        </header>

        {/* Breathing */}
        <section className="mt-8 flex flex-col items-center" aria-label="Breathing guide">
          <button
            type="button"
            onClick={toggleBreath}
            className="relative grid h-64 w-64 place-items-center sm:h-72 sm:w-72"
            aria-label={start === null ? "Start breathing guide" : "Stop breathing guide"}
          >
            <span className="breath-ring absolute inset-0" aria-hidden />
            <span className="breath absolute inset-0" style={{ transform: `scale(${b?.scale ?? 0.7})` }} aria-hidden />
            <span className="relative text-center">
              <span className="block font-serif text-2xl">{b ? WORD[b.kind] : "Tap to begin"}</span>
              <span className="calm-muted block text-sm tabular-nums" aria-live="polite">
                {b ? `${b.left}` : PATTERNS[pattern].label}
              </span>
            </span>
          </button>
          <p className="calm-muted mt-3 h-5 text-xs">
            {b ? (b.cycles > 0 ? `${b.cycles} breath${b.cycles > 1 ? "s" : ""} · tap the circle to stop` : "tap the circle to stop") : PATTERNS[pattern].hint}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {Object.entries(PATTERNS).map(([k, p]) => (
              <button
                key={k}
                type="button"
                className="calm-chip"
                aria-pressed={pattern === k}
                onClick={() => {
                  setPattern(k);
                  if (start !== null) setStart(Date.now());
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>

        {/* Sound */}
        <section className="mt-6 flex flex-wrap items-center justify-center gap-2" aria-label="Ambient sound">
          {([null, "rain", "brown", "pink"] as (Ambient | null)[]).map((s) => (
            <button key={s ?? "off"} type="button" className="calm-chip" aria-pressed={sound === s} onClick={() => chooseSound(s)}>
              {s ? AMBIENT_LABEL[s] : "Silence"}
            </button>
          ))}
          {sound && (
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                player.current?.setVolume(v);
              }}
              aria-label="Volume"
              className="w-28 accent-[#d9bd8c]"
            />
          )}
        </section>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          <Poster key={posterIdx} index={posterIdx} size="compact" mood="calm" label="for right now" />

          <section className="calm-glass flex flex-col p-5" aria-label="Let it go">
            <h2 className="font-serif text-lg">Let it go</h2>
            <p className="calm-muted text-xs">Write whatever is weighing on you. It isn&apos;t saved anywhere.</p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="the mock went badly… I'm behind on graphs… everyone else seems ahead…"
              className={`mt-3 w-full flex-1 resize-none rounded-lg border border-current/15 bg-transparent p-3 text-sm outline-none placeholder:opacity-40 focus:border-current/40 ${releasing ? "letting-go" : ""}`}
            />
            <div className="mt-3 flex items-center gap-3">
              <button type="button" className="calm-chip" onClick={letGo} disabled={!text.trim() || releasing}>
                {releasing ? "letting go…" : "Let it go"}
              </button>
              {released > 0 && !releasing && <span className="calm-muted text-xs">Gone. Now just the next small thing.</span>}
            </div>
          </section>
        </div>

        <p className="calm-muted mt-auto pt-10 text-center text-xs">
          <Link href="/wall" className="underline underline-offset-4 hover:opacity-100">Poster wall</Link>
          <span className="mx-2">·</span>
          <Link href="/" className="underline underline-offset-4 hover:opacity-100">Back to today</Link>
        </p>
      </div>
    </div>
  );
}
