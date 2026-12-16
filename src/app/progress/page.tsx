import { Suspense } from "react";
import { db } from "@/lib/db";
import { getProgress } from "@/lib/progress/queries";
import { aiEnabled, type ProgressTake, type WeeklyReview } from "@/lib/ai/senior";
import { istYmd, mondayOf } from "@/lib/planner/service";
import { measureSpeed } from "@/lib/planner/speed-db";
import { COMPANY_TIER_LABEL } from "@/lib/enums";
import { RATING_TARGET } from "@/lib/readiness";
import { ActivityCalendar, RatingLine, WeeklyBars } from "./charts";
import { AskSenior, WeeklyButton } from "./ui";

export const metadata = { title: "Progress · Senior" };

export default function ProgressPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-2xl">Progress</h1>
        <p className="text-sm text-muted">Numbers from LeetCode, Codeforces and your A2Z sheet. No flattering estimates: anything not measured yet counts as zero.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface p-4 ${className}`}>
      <h2 className="mb-3 text-xs font-medium tracking-wide text-faint uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="text-xs text-faint">{label}</div>
      <div className="font-serif text-3xl">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

const TAKE_LABEL: Record<ProgressTake["amazonOnTrack"], string> = {
  on_track: "On track for Amazon",
  borderline: "Borderline for Amazon",
  off_track: "Off track for Amazon",
  too_early_to_tell: "Too early to tell",
};

async function Content() {
  const p = await getProgress();
  const takeRow = await db.aiReview.findFirst({ where: { kind: "PROGRESS" }, orderBy: { createdAt: "desc" } });
  const take = takeRow ? (JSON.parse(takeRow.outputJson) as ProgressTake) : null;
  const weeklyRow = await db.aiReview.findFirst({ where: { kind: "WEEKLY" }, orderBy: { createdAt: "desc" } });
  const weekly = weeklyRow ? (JSON.parse(weeklyRow.outputJson) as WeeklyReview) : null;
  const thisWeek = mondayOf(istYmd(new Date(p.today + "T12:00:00+05:30")));
  const speed = (await measureSpeed(db)).filter((x) => x.evidence >= 3);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  return (
    <>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Streak" value={`${p.streak}d`} sub={p.lcStreak != null ? `best this year: ${p.lcStreak}d` : undefined} />
        <Stat label="Last 7 days" value={p.last7} sub={`submissions · ${p.activeLast30}/30 days active`} />
        <Stat label="A2Z solved" value={`${pct(p.sheet.solved, p.sheet.total)}%`} sub={`${p.sheet.solved}/${p.sheet.total} · ${p.sheet.revised} revised`} />
        <Stat
          label="LeetCode solved"
          value={p.lcSolved?.all ?? "—"}
          sub={p.lcSolved ? `${p.lcSolved.easy} E · ${p.lcSolved.medium} M · ${p.lcSolved.hard} H` : "sync to fill"}
        />
      </section>

      {/* Senior's take */}
      <Card title="Senior's take">
        {take ? (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="rounded-full border border-line px-2 py-0.5 text-xs">{TAKE_LABEL[take.amazonOnTrack]}</span>
              <span className="text-xs text-faint">{takeRow!.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</span>
            </div>
            <p className="font-serif text-lg leading-snug">{take.verdict}</p>
            <p className="text-muted">{take.amazonReason}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {take.problems.length > 0 && (
                <div>
                  <div className="mb-1 text-xs text-faint">What&apos;s going wrong</div>
                  <ul className="list-disc space-y-1 pl-5">{take.problems.map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              )}
              <div>
                <div className="mb-1 text-xs text-faint">This week</div>
                <ul className="list-disc space-y-1 pl-5">{take.thisWeek.map((s) => <li key={s}>{s}</li>)}</ul>
              </div>
            </div>
            {take.wentWell.length > 0 && <p className="text-xs text-muted">Going well: {take.wentWell.join(" · ")}</p>}
          </div>
        ) : (
          <p className="text-sm text-muted">No analysis yet.</p>
        )}
        <div className="mt-3">
          <AskSenior enabled={aiEnabled()} hasTake={!!take} />
        </div>
      </Card>

      <Card title={`Weekly review${weeklyRow ? ` · week of ${weeklyRow.refId}` : ""}`}>
        {weekly ? (
          <div className="space-y-2 text-sm">
            <p className="font-serif text-lg leading-snug">{weekly.headline}</p>
            <p>
              <span className={weekly.amazonOnTrack === "on_track" ? "text-accent" : weekly.amazonOnTrack === "off_track" ? "text-bad" : "text-warn"}>{TAKE_LABEL[weekly.amazonOnTrack]}</span>
              <span className="text-muted"> · {weekly.amazonReason}</span>
            </p>
            <p className="text-muted">{weekly.vsRoadmap}</p>
            {weekly.slips.length > 0 && <p className="text-muted">Slipped: {weekly.slips.join(" · ")}</p>}
            <p className="text-muted">Re-plan: {weekly.replan}</p>
            <div>
              <div className="text-xs text-faint">Next week</div>
              <ul className="list-disc pl-5">
                {weekly.nextWeek.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">No weekly review yet. Every Sunday: re-plan the roadmap from your real pace, then Senior reviews the week.</p>
        )}
        {weeklyRow?.refId !== thisWeek || !weekly ? (
          <div className="mt-3">
            <WeeklyButton enabled={aiEnabled()} has={false} />
          </div>
        ) : (
          <div className="mt-3">
            <WeeklyButton enabled={aiEnabled()} has />
          </div>
        )}
      </Card>

      <Card title="Learning speed by topic">
        {speed.length ? (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-faint">
              <tr>
                <th className="py-1 font-normal">Step</th>
                <th className="font-normal">Verdict</th>
                <th className="font-normal">Time vs expected</th>
                <th className="hidden font-normal sm:table-cell">Signals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {speed.map((x) => (
                <tr key={x.step}>
                  <td className="py-1.5 pr-2">{x.step}</td>
                  <td className={x.strength === "WEAK" ? "text-bad" : x.strength === "STRONG" ? "text-accent" : "text-muted"}>{x.strength?.toLowerCase() ?? "too little data"}</td>
                  <td className="font-mono text-xs">{x.timeRatio != null ? `${x.timeRatio.toFixed(1)}×` : "—"}</td>
                  <td className="hidden text-xs text-muted sm:table-cell">{x.notes.join(" · ") || `${x.evidence} data points`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-muted">Not enough data yet. Log time taken and how it went on solved problems, revise on /revise, and take step tests: the roadmap then plans each topic at your measured speed.</p>
        )}
        <p className="mt-2 text-xs text-faint">Measured from time taken vs expected (Easy 15 / Medium 30 / Hard 45 min), first-try acceptance, hints/solutions used, revision recall and test results. Weak or slow topics get more time in the roadmap; fast ones get compressed.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Submissions per day (26 weeks)">
          <ActivityCalendar days={p.days} />
        </Card>
        <Card title="A2Z solved per week">
          <WeeklyBars weeks={p.weeks} />
          <p className="mt-1 text-xs text-faint">Auto-synced problems use the date LeetCode accepted them; older ones show as the day you ticked them.</p>
        </Card>
      </div>

      {/* Readiness */}
      <Card title="Readiness by company tier">
        <div className="grid gap-4 md:grid-cols-2">
          {p.readiness.map((r) => (
            <div key={r.tier} className="rounded-lg bg-surface-2 p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm">{COMPANY_TIER_LABEL[r.tier]}</span>
                <span className="font-serif text-3xl">{r.score}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-surface">
                <div className="h-1.5 rounded-full bg-series" style={{ width: `${r.score}%` }} />
              </div>
              <div className="mt-2 text-xs text-faint">What&apos;s dragging it down</div>
              <ul className="mt-1 space-y-0.5 text-xs text-muted">
                {r.dragging.map((d) => (
                  <li key={d.key}>
                    <span className="text-ink">{d.label}</span> ({Math.round(d.weight * 100)}% weight): {d.note}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-faint">
          Score = weighted mix of A2Z solved, revised, step breadth, contest rating vs tier target, verified project milestones, CS fundamentals, timed tests and mock interviews. Capped below 100
          until every A2Z problem is solved and revised.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Weak topics">
          {!p.weakTopics.length && <p className="text-sm text-muted">Not enough signal yet. Revise and do contests.</p>}
          <ol className="space-y-2 text-sm">
            {p.weakTopics.map((w, i) => (
              <li key={w.topic}>
                <span className="mr-2 font-mono text-xs text-faint">{i + 1}</span>
                {w.topic}
                <div className="pl-5 text-xs text-muted">{w.evidence.join(" · ")}</div>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Contest rating">
          {p.ratings.LEETCODE.length >= 2 ? (
            <RatingLine points={p.ratings.LEETCODE} target={RATING_TARGET.AMAZON} />
          ) : (
            <div className="text-sm">
              <div className="font-serif text-3xl">{p.ratings.LEETCODE[0]?.rating ?? "unrated"}</div>
              <p className="text-muted">
                LeetCode · {p.ratings.LEETCODE.length} rated contest{p.ratings.LEETCODE.length === 1 ? "" : "s"}. The graph appears after your second. Target for Amazon-level
                OAs: {RATING_TARGET.AMAZON}+.
              </p>
            </div>
          )}
          <div className="mt-3 text-sm">
            {p.hasCfHandle ? (
              p.ratings.CODEFORCES.length >= 2 ? (
                <RatingLine points={p.ratings.CODEFORCES} target={1400} />
              ) : (
                <p className="text-muted">Codeforces: {p.ratings.CODEFORCES[0]?.rating ?? "no rated rounds yet"}</p>
              )
            ) : (
              <p className="text-xs text-faint">Add your Codeforces handle in Profile to track CF rating.</p>
            )}
          </div>
        </Card>
      </div>

      <Card title="A2Z by step">
        <ul className="space-y-1.5 text-sm">
          {p.stepRows.map((s) => (
            <li key={s.order} className="grid grid-cols-[1.5rem_1fr_4rem] items-center gap-2 sm:grid-cols-[1.5rem_16rem_1fr_4rem]">
              <span className="text-right font-mono text-xs text-faint">{s.order}</span>
              <span className="truncate text-muted">{s.title}</span>
              <span className="hidden h-1.5 rounded-full bg-surface-2 sm:block">
                <span className="block h-1.5 rounded-full bg-series" style={{ width: `${pct(s.solved, s.total)}%` }} />
              </span>
              <span className="text-right font-mono text-xs">
                {s.solved}/{s.total}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Daily plan completion">
        <p className="text-sm text-muted">Starts in Phase 3 with the daily check-in and planner.</p>
      </Card>
    </>
  );
}
