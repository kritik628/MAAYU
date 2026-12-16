"use client";

/**
 * Small hand-rolled SVG charts (no chart lib). One series each, colored with the
 * validated --series-1; text stays in text inks; every chart has hover + a table view.
 */
import { useEffect, useRef, useState } from "react";

const fmtDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function Tooltip({ x, y, children }: { x: number | string; y: number; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-surface-2 px-2 py-1 text-xs whitespace-nowrap text-ink shadow"
      style={{ left: x, top: y - 6 }}
    >
      {children}
    </div>
  );
}

function TableToggle({ children }: { children: React.ReactNode }) {
  return (
    <details className="mt-2 text-xs text-muted">
      <summary className="cursor-pointer text-faint">table view</summary>
      <div className="mt-1 max-h-48 overflow-auto">{children}</div>
    </details>
  );
}

// ───────── Activity calendar (sequential: surface → series) ─────────

const LEVELS = [0, 1, 3, 6, 10]; // submissions thresholds
const levelOf = (n: number) => LEVELS.reduce((l, t, i) => (n >= t ? i : l), 0);
const levelFill = (l: number) => (l === 0 ? "var(--surface-2)" : `color-mix(in oklab, var(--series-1) ${[0, 35, 60, 80, 100][l]}%, var(--surface))`);

export function ActivityCalendar({ days }: { days: { date: string; n: number }[] }) {
  const [hover, setHover] = useState<{ x: number; y: number; d: { date: string; n: number } } | null>(null);
  // On narrow screens the calendar scrolls sideways: start at the most recent weeks.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  const cell = 12;
  const gap = 3;
  const firstDow = (new Date(`${days[0].date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cols = Math.ceil((days.length + firstDow) / 7);
  const w = cols * (cell + gap);
  const h = 7 * (cell + gap);
  const months: { x: number; label: string }[] = [];
  days.forEach((d, i) => {
    if (d.date.endsWith("-01") || i === 0) {
      const col = Math.floor((i + firstDow) / 7);
      const prev = months.at(-1);
      if (prev && col * (cell + gap) - prev.x < 3 * (cell + gap)) months.pop(); // too close: keep the newer month
      months.push({ x: col * (cell + gap), label: new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }) });
    }
  });
  return (
    <div>
      <div ref={scroller} className="relative overflow-x-auto">
        <svg width={w} height={h + 16} role="img" aria-label="Submissions per day, last 26 weeks" onMouseLeave={() => setHover(null)}>
          {months.map((m) => (
            <text key={m.x} x={m.x} y={10} className="fill-faint text-[10px]">
              {m.label}
            </text>
          ))}
          <g transform="translate(0,16)">
            {days.map((d, i) => {
              const idx = i + firstDow;
              const x = Math.floor(idx / 7) * (cell + gap);
              const y = (idx % 7) * (cell + gap);
              return (
                <rect
                  key={d.date}
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx={2}
                  fill={levelFill(levelOf(d.n))}
                  onMouseEnter={() => setHover({ x: x + cell / 2, y: y + 16, d })}
                />
              );
            })}
          </g>
        </svg>
        {hover && (
          <Tooltip x={hover.x} y={hover.y}>
            <span className="font-mono">{hover.d.n}</span> submissions · {fmtDay(hover.d.date)}
          </Tooltip>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1 text-[10px] text-faint">
        less
        {LEVELS.map((_, l) => (
          <span key={l} className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: levelFill(l) }} />
        ))}
        more
      </div>
      <TableToggle>
        <table>
          <tbody>
            {days.filter((d) => d.n > 0).reverse().map((d) => (
              <tr key={d.date}>
                <td className="pr-4">{d.date}</td>
                <td className="font-mono">{d.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );
}

// ───────── Weekly bars ─────────

export function WeeklyBars({ weeks }: { weeks: { week: string; solved: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560;
  const H = 140;
  const pad = { l: 24, b: 18, t: 8 };
  const max = Math.max(5, ...weeks.map((w) => w.solved));
  const bw = (W - pad.l) / weeks.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="A2Z problems solved per week" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" className="fill-faint text-[9px]">
                {t}
              </text>
            </g>
          ))}
          {weeks.map((w, i) => {
            const x = pad.l + i * bw;
            const top = y(w.solved);
            const bh = H - pad.b - top;
            const r = Math.min(4, bh);
            const bx = x + 2 + bw * 0.15;
            const bwid = bw * 0.7 - 4;
            return (
              <g key={w.week} onMouseEnter={() => setHover(i)}>
                <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                {w.solved > 0 && (
                  <path
                    d={`M${bx},${H - pad.b} V${top + r} Q${bx},${top} ${bx + r},${top} H${bx + bwid - r} Q${bx + bwid},${top} ${bx + bwid},${top + r} V${H - pad.b} Z`}
                    fill="var(--series-1)"
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {(i % 3 === 2 || i === weeks.length - 1) && (
                  <text x={x + bw / 2} y={H - 4} textAnchor="middle" className="fill-faint text-[9px]">
                    {i === weeks.length - 1 ? "this wk" : fmtDay(w.week)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <Tooltip x={`${((pad.l + (hover + 0.5) * bw) / W) * 100}%`} y={0}>
            <span className="font-mono">{weeks[hover].solved}</span> solved · week of {fmtDay(weeks[hover].week)}
          </Tooltip>
        )}
      </div>
      <TableToggle>
        <table>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <td className="pr-4">{w.week}</td>
                <td className="font-mono">{w.solved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );
}

// ───────── Rating line ─────────

export function RatingLine({ points, target }: { points: { date: string; name: string; rating: number }[]; target: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560;
  const H = 160;
  const pad = { l: 34, r: 10, t: 10, b: 18 };
  const vals = [...points.map((p) => p.rating), target];
  const lo = Math.floor((Math.min(...vals) - 50) / 100) * 100;
  const hi = Math.ceil((Math.max(...vals) + 50) / 100) * 100;
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo));
  const ticks = [lo, Math.round((lo + hi) / 200) * 100, hi];
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Contest rating over time" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" className="fill-faint text-[9px]">
                {t}
              </text>
            </g>
          ))}
          <line x1={pad.l} x2={W - pad.r} y1={y(target)} y2={y(target)} stroke="var(--muted)" strokeDasharray="4 4" />
          <text x={W - pad.r} y={y(target) - 4} textAnchor="end" className="fill-muted text-[9px]">
            Amazon target {target}
          </text>
          <polyline points={points.map((p, i) => `${x(i)},${y(p.rating)}`).join(" ")} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
          {points.map((p, i) => (
            <g key={p.date + p.name} onMouseEnter={() => setHover(i)}>
              <circle cx={x(i)} cy={y(p.rating)} r={12} fill="transparent" />
              <circle cx={x(i)} cy={y(p.rating)} r={4} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--faint)" />}
        </svg>
        {hover !== null && (
          <Tooltip x={`${(x(hover) / W) * 100}%`} y={(y(points[hover].rating) / H) * 160}>
            <span className="font-mono">{points[hover].rating}</span> · {points[hover].name} · {fmtDay(points[hover].date)}
          </Tooltip>
        )}
      </div>
      <TableToggle>
        <table>
          <tbody>
            {points.map((p) => (
              <tr key={p.date + p.name}>
                <td className="pr-4">{p.date}</td>
                <td className="pr-4">{p.name}</td>
                <td className="font-mono">{p.rating}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </div>
  );
}
