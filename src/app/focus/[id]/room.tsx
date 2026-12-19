"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Poster } from "@/components/posters/Poster";
import { indicesFor } from "@/lib/quotes";
import { AMBIENT_LABEL, AmbientPlayer, type Ambient } from "@/lib/focus/ambient";
import { PRESETS, advance, initial, mmss, pause, phaseMs, remaining, reset, start, takeMinutes, tick, type Settings, type TimerState } from "@/lib/focus/pomodoro";
import { KIND_LABEL } from "../../today-ui";
import { completeFromFocus, logFocus } from "../actions";

type Item = { id: number; kind: string; title: string; url: string | null; detail: string | null; minutes: number; status: string; focusMin: number; carryCount: number };

const CALM = indicesFor("calm");
const PUSH = indicesFor("push");
const PHASE_LABEL = { WORK: "Focus", SHORT: "Short break", LONG: "Long break" } as const;

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function FocusRoom({ item }: { item: Item }) {
  const key = `focus:${item.id}`;
  const [preset, setPreset] = useState<keyof typeof PRESETS>("25/5");
  const settings: Settings = PRESETS[preset];
  const [t, setT] = useState<TimerState>(() => initial(PRESETS["25/5"]));
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState<Ambient | null>(null);
  const [volume, setVolume] = useState(0.5);
  const [logged, setLogged] = useState(item.focusMin);
  const [finished, setFinished] = useState<{ nextId: number | null; nextTitle: string | null } | null>(item.status === "DONE" ? { nextId: null, nextTitle: null } : null);
  const [pending, go] = useTransition();
  const player = useRef<AmbientPlayer | null>(null);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Restore from this device (survives refresh / closing the tab).
  useEffect(() => {
    const p = load<keyof typeof PRESETS>("focus:preset", "25/5");
    const s = load<{ sound: Ambient | null; volume: number }>("focus:sound", { sound: null, volume: 0.5 });
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore of saved state after hydration */
    setPreset(PRESETS[p] ? p : "25/5");
    setT(load<TimerState>(key, initial(PRESETS[PRESETS[p] ? p : "25/5"])));
    setVolume(s.volume);
    setNow(Date.now());
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [key]);

  useEffect(() => {
    if (ready) localStorage.setItem(key, JSON.stringify(t));
  }, [key, t, ready]);

  const flush = useCallback(
    (state: TimerState) => {
      const { minutes, state: rest } = takeMinutes(state);
      if (minutes > 0) {
        setLogged((l) => l + minutes);
        void logFocus(item.id, minutes);
      }
      return rest;
    },
    [item.id],
  );

  // Clock: 4 ticks a second while running; phase ends chime and move on.
  useEffect(() => {
    if (!t.running) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const r = tick(tRef.current, settings, n);
      if (r.ended) {
        player.current ??= new AmbientPlayer();
        player.current.chime();
        navigator.vibrate?.(200);
        setT(r.ended === "WORK" ? flush(r.state) : r.state);
      }
    }, 250);
    return () => clearInterval(iv);
  }, [t.running, settings, flush]);

  const left = ready ? remaining(t, now) : phaseMs("WORK", settings);
  useEffect(() => {
    document.title = ready && t.running ? `${mmss(left)} · ${PHASE_LABEL[t.phase]}` : "Focus · Jaanu";
  }, [left, t.running, t.phase, ready]);
  useEffect(() => () => {
    document.title = "Jaanu";
    player.current?.close();
  }, []);

  const toggle = useCallback(() => {
    const n = Date.now();
    setNow(n);
    setT((cur) => (cur.running ? flush(pause(cur, n)) : start(cur, n)));
  }, [flush]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const chooseSound = (s: Ambient | null) => {
    setSound(s);
    player.current ??= new AmbientPlayer();
    if (s) player.current.play(s, volume);
    else player.current.stop();
    localStorage.setItem("focus:sound", JSON.stringify({ sound: s, volume }));
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    player.current?.setVolume(v);
    localStorage.setItem("focus:sound", JSON.stringify({ sound, volume: v }));
  };
  const changePreset = (p: keyof typeof PRESETS) => {
    setPreset(p);
    localStorage.setItem("focus:preset", JSON.stringify(p));
    if (!t.running) setT((cur) => ({ ...cur, leftMs: phaseMs(cur.phase, PRESETS[p]) }));
  };

  const done = () => {
    const n = Date.now();
    const paused = pause(t, n);
    const last = Math.round(paused.unloggedMs / 60_000);
    setT({ ...initial(settings), done: paused.done });
    localStorage.removeItem(key);
    player.current?.stop();
    setSound(null);
    go(async () => {
      setLogged((l) => l + last);
      setFinished(await completeFromFocus(item.id, last));
    });
  };

  const external = !!item.url && /^https?:/.test(item.url);
  const total = phaseMs(t.phase, settings);
  const progress = ready ? 1 - left / total : 0;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg">
      <div className="mx-auto flex min-h-full max-w-xl flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 text-sm">
          <Link href="/" className="text-muted hover:text-ink">← Today</Link>
          <span className="flex-1" />
          <span className="text-xs text-faint">{logged > 0 ? `${logged} min focused on this` : `planned ${item.minutes} min`}</span>
        </div>

        <div className="mt-10 space-y-2 text-center sm:mt-14">
          <div className="text-xs tracking-wide text-faint uppercase">{KIND_LABEL[item.kind] ?? item.kind}</div>
          <h1 className="font-serif text-2xl leading-snug sm:text-3xl">{item.title}</h1>
          {item.detail && <p className="text-sm text-muted">{item.detail}</p>}
          {item.url && (
            external ? (
              <a href={item.url} target="_blank" rel="noreferrer" className="inline-block text-sm text-accent hover:underline">Open ↗</a>
            ) : (
              <Link href={item.url} className="inline-block text-sm text-accent hover:underline">Open</Link>
            )
          )}
        </div>

        {finished ? (
          <div className="mt-14 space-y-4 text-center">
            <p className="tick text-lg text-accent">Done. {logged > 0 ? `${logged} focused minutes.` : ""}</p>
            {finished.nextId ? (
              <p className="text-sm text-muted">
                Next: <Link href={`/focus/${finished.nextId}`} className="text-ink underline">{finished.nextTitle}</Link>
              </p>
            ) : (
              <p className="text-sm text-muted">Nothing else open on today&apos;s plan.</p>
            )}
            <Link href="/" className="btn">Back to Today</Link>
            <div className="mx-auto max-w-sm pt-6 text-left">
              <Poster index={PUSH[item.id % PUSH.length]} size="compact" mood="push" label="well done" />
            </div>
          </div>
        ) : (
          <>
            <div className="mt-12 flex flex-col items-center gap-2">
              <div className={`text-xs tracking-wide uppercase ${t.phase === "WORK" ? "text-faint" : "text-accent"}`}>
                {PHASE_LABEL[t.phase]}
                {t.phase === "WORK" ? ` · block ${(t.done % settings.longEvery) + 1} of ${settings.longEvery}` : ""}
              </div>
              <div className="font-mono text-7xl font-light tabular-nums sm:text-8xl" role="timer" aria-live="off" suppressHydrationWarning>
                {mmss(left)}
              </div>
              <div className="mt-1 h-1 w-56 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <div className="mt-5 flex items-center gap-2">
                <button type="button" className="btn btn-accent min-w-28 justify-center" onClick={toggle} disabled={!ready}>
                  {t.running ? "Pause" : left < total ? "Resume" : t.phase === "WORK" ? "Start" : "Start break"}
                </button>
                {t.phase !== "WORK" ? (
                  <button type="button" className="btn" onClick={() => setT((c) => advance(c, settings, Date.now()))}>Skip break</button>
                ) : (
                  left < total && <button type="button" className="btn" onClick={() => setT((c) => flush(reset(c, settings, Date.now())))}>Reset</button>
                )}
              </div>
              <p className="hidden text-xs text-faint sm:block">Space to start or pause</p>
            </div>

            {t.phase !== "WORK" && (
              <div className="mx-auto mt-10 w-full max-w-sm">
                <p className="mb-3 text-center text-xs text-muted">Stand up. Drink water. Look at something far away.</p>
                <Poster index={CALM[(t.done + item.id) % CALM.length]} size="compact" mood="calm" label="break" />
              </div>
            )}

            <div className="mt-12 space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs text-faint">Timer</span>
                {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((p) => (
                  <button key={p} type="button" aria-pressed={preset === p} className={`rounded-full border px-3 py-1 text-xs ${preset === p ? "border-accent text-ink" : "border-line text-muted"}`} onClick={() => changePreset(p)} disabled={t.running}>
                    {p}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs text-faint">Sound</span>
                {([null, "rain", "brown", "pink"] as (Ambient | null)[]).map((s) => (
                  <button key={s ?? "off"} type="button" aria-pressed={sound === s} className={`rounded-full border px-3 py-1 text-xs ${sound === s ? "border-accent text-ink" : "border-line text-muted"}`} onClick={() => chooseSound(s)}>
                    {s ? AMBIENT_LABEL[s] : "Off"}
                  </button>
                ))}
                {sound && (
                  <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => changeVolume(Number(e.target.value))} aria-label="Volume" className="w-24 accent-[var(--accent)]" />
                )}
              </div>
            </div>

            <div className="mt-auto pt-12 text-center">
              <button type="button" className="btn" onClick={done} disabled={pending}>
                {pending ? "Saving…" : "✓ Done with this task"}
              </button>
              {item.carryCount >= 2 && <p className="mt-2 text-xs text-warn">Carried {item.carryCount} days. Just start: one focus block is enough to break it.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
