import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { activeRoadmap, getBaseline, istYmd } from "@/lib/planner/service";
import type { RoadmapDiff, RoadmapSummary } from "@/lib/planner/roadmap";
import { nowMs } from "@/lib/time";
import { ReplanButton, StepModeSelect } from "./ui";

export const metadata = { title: "Roadmap · Senior" };

const TRACK_LABEL: Record<string, string> = {
  REVISION: "Revision",
  DSA: "DSA (A2Z)",
  TEST: "Tests",
  CS: "CS fundamentals",
  PROJECT: "BarberBook",
  CONTEST: "Contests",
  AMAZON: "Amazon prep",
  MOCK: "Mocks",
};
const TRACK_ORDER = ["REVISION", "DSA", "TEST", "CS", "PROJECT", "CONTEST", "AMAZON", "MOCK"];
const fmtDay = (d: Date | string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(typeof d === "string" ? new Date(`${d}T00:00:00+05:30`) : d);

export default function RoadmapPage() {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">Roadmap</h1>
          <p className="text-sm text-muted">Week by week until placement season. Re-computed from your real pace every Sunday, and whenever you fall behind.</p>
        </div>
        <ReplanButton />
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  const [roadmap, base, steps, profile] = await Promise.all([
    activeRoadmap(db),
    getBaseline(db),
    db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" } }),
    db.profile.findUnique({ where: { id: 1 } }),
  ]);
  if (!roadmap)
    return (
      <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
        No roadmap yet. Take the{" "}
        <Link href="/diagnostic" className="text-ink underline">
          diagnostic
        </Link>{" "}
        or check in on{" "}
        <Link href="/" className="text-ink underline">
          Today
        </Link>{" "}
        (that creates one from your profile), or press Re-plan now.
      </p>
    );

  const s = JSON.parse(roadmap.summaryJson ?? "{}") as RoadmapSummary;
  const diff = roadmap.diffJson ? (JSON.parse(roadmap.diffJson) as RoadmapDiff) : null;
  const thisWeek = Math.floor((nowMs() - roadmap.startDate.getTime()) / (7 * 86400e3));
  const weeks = [...new Set(roadmap.items.map((i) => i.weekIndex))].sort((a, b) => a - b);
  const pillClass = s.feasible ? "text-accent" : "text-bad";

  return (
    <>
      <section className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={`text-sm font-medium ${pillClass}`}>{s.feasible ? "Fits" : "Doesn't fit"}</span>
          <span className="text-xs text-faint">
            v{roadmap.version} · {roadmap.reason} · {fmtDay(roadmap.createdAt)}
          </span>
        </div>
        <p className="font-serif text-lg leading-snug">{s.message}</p>
        {s.paceNote && <p className="text-sm text-muted">{s.paceNote}</p>}
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Fact label="Weeks left" value={`${s.weeks}`} sub={`${s.hoursPerDay} h/day × 6 days`} />
          <Fact label="DSA (new problems)" value={`${s.dsa.neededHours} h`} sub={`needed · ${s.dsa.availableHours} h available`} warn={s.dsa.neededHours > s.dsa.availableHours * 1.05} />
          <Fact
            label="BarberBook"
            value={`${s.project.neededHours} h`}
            sub={s.project.finishWeek == null || s.project.finishWeek < 0 ? "nothing left" : `done in week ${s.project.finishWeek + 1} · must be by week ${s.project.mustFinishBy}`}
            warn={(s.project.finishWeek ?? 0) > s.project.mustFinishBy}
          />
          <Fact label="CS fundamentals" value={`${s.cs.neededHours} h`} sub={`needed · ${s.cs.availableHours} h available`} warn={s.cs.neededHours > s.cs.availableHours} />
        </dl>
        {!s.feasible && (
          <p className="text-sm">
            To fit everything: <span className="font-mono">{s.requiredHoursPerDay} h/day</span>. Change your daily hours on{" "}
            <Link href="/profile" className="underline">
              Profile
            </Link>{" "}
            (currently {profile?.dailyHoursDefault} h), then re-plan.
          </p>
        )}
        {s.sprintWeeks > 0 && <p className="text-sm text-muted">{s.sprintWeeks === 1 ? "Week 1" : `Weeks 1–${s.sprintWeeks}`}: revision sprint. 60% of DSA time goes to revising what you&apos;ve already solved.</p>}
        {s.cuts.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-warn">{s.cuts.length} cuts to make it fit</summary>
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted">
              {s.cuts.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {diff && (diff.moved.length + diff.added.length + diff.removed.length + diff.cutsAdded.length + diff.cutsRestored.length > 0) && (
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">What changed in this re-plan</h2>
          <ul className="space-y-1">
            {diff.moved.map((m) => (
              <li key={`m${m.track}${m.topic}`}>
                <span className={m.to > m.from ? "text-warn" : "text-accent"}>{m.to > m.from ? "later" : "earlier"}</span> {TRACK_LABEL[m.track] ?? m.track} · {m.topic}: finishes week of {fmtDay(m.to)} (was {fmtDay(m.from)})
              </li>
            ))}
            {diff.added.map((m) => (
              <li key={`a${m.track}${m.topic}`}>
                <span className="text-accent">added</span> {TRACK_LABEL[m.track] ?? m.track} · {m.topic}
              </li>
            ))}
            {diff.removed.map((m) => (
              <li key={`r${m.track}${m.topic}`}>
                <span className="text-muted">gone</span> {TRACK_LABEL[m.track] ?? m.track} · {m.topic} (finished, or cut)
              </li>
            ))}
            {diff.cutsAdded.map((c) => (
              <li key={`c${c}`}>
                <span className="text-bad">cut</span> {c}
              </li>
            ))}
            {diff.cutsRestored.map((c) => (
              <li key={`b${c}`}>
                <span className="text-accent">back in</span> {c}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Week by week</h2>
        {weeks.map((w) => {
          const items = roadmap.items.filter((i) => i.weekIndex === w);
          const start = items[0].weekStart;
          const past = w < thisWeek;
          return (
            <details key={w} open={w === thisWeek || w === thisWeek + 1} className={`rounded-xl border bg-surface ${w === thisWeek ? "border-accent" : "border-line"} ${past ? "opacity-60" : ""}`}>
              <summary className="flex flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-sm">
                <span className="font-mono text-xs text-faint">W{w + 1}</span>
                <span>{fmtDay(start)}</span>
                {w === thisWeek && <span className="text-xs text-accent">this week</span>}
                <span className="flex-1 truncate text-xs text-muted">
                  {[...new Set(items.filter((i) => i.track === "DSA" || i.track === "CS" || i.track === "PROJECT").map((i) => i.topic))].join(" · ")}
                </span>
              </summary>
              <div className="space-y-2 border-t border-line px-4 py-3 text-sm">
                {TRACK_ORDER.filter((t) => items.some((i) => i.track === t)).map((t) => (
                  <div key={t} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
                    <span className="text-xs text-faint">{TRACK_LABEL[t]}</span>
                    <ul className="space-y-0.5">
                      {items
                        .filter((i) => i.track === t)
                        .map((i) => (
                          <li key={i.id}>
                            {i.topic !== "LeetCode" && i.topic !== TRACK_LABEL[t] && <span className="text-ink">{i.topic}: </span>}
                            <span className="text-muted">{i.target}</span>
                            {i.notes && <span className="text-xs text-faint"> · {i.notes}</span>}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Baseline</h2>
          {base ? (
            <>
              <p className="text-xs text-faint">From your diagnostic on {fmtDay(istYmd(base.finishedAt))}</p>
              <ul className="mt-2 space-y-0.5">
                {Object.entries(base.baseline.patterns).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span className="text-muted">{k}</span>
                    <span className={v === "WEAK" ? "text-bad" : v === "STRONG" ? "text-accent" : ""}>{v.toLowerCase()}</span>
                  </li>
                ))}
                {Object.entries(base.baseline.cs).map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span className="text-muted">{k} quiz</span>
                    <span className="font-mono">{Math.round(v * 100)}%</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-muted">
              No diagnostic yet: strengths come from your profile and revision results.{" "}
              <Link href="/diagnostic" className="text-ink underline">
                Take it
              </Link>
              .
            </p>
          )}
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">A2Z steps: full or skim</h2>
          <p className="mb-2 text-xs text-faint">Skim schedules only LeetCode Medium/Hard problems from a step. Changing this re-plans.</p>
          <ul className="space-y-1">
            {steps.map((st) => (
              <li key={st.id} className="flex items-center gap-2">
                <span className="w-5 text-right font-mono text-xs text-faint">{st.order}</span>
                <span className="flex-1 truncate text-muted">{st.title}</span>
                <StepModeSelect stepId={st.id} mode={st.planMode} />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function Fact({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className={`font-serif text-xl ${warn ? "text-bad" : ""}`}>{value}</dd>
      <dd className="text-xs text-muted">{sub}</dd>
    </div>
  );
}
