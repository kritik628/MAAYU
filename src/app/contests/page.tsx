import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db, parseJsonArray } from "@/lib/db";
import type { ContestAnalysis } from "@/lib/contest/analyze";
import type { ContestReview } from "@/lib/ai/senior";
import { aiEnabled } from "@/lib/ai/senior";
import { ContestReminders } from "@/components/ContestReminders";
import { SyncButton } from "@/components/SyncButton";
import { ContestFlags, Reanalyze, UpsolveRow } from "./ui";
import { nowMs } from "@/lib/time";

export const metadata = { title: "Contests · Maayu" };

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);
const rel = (d: Date, now: number) => {
  const h = Math.round((d.getTime() - now) / 3600e3);
  return h < 24 ? `in ${h}h` : `in ${Math.round(h / 24)}d`;
};

export default function ContestsPage() {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">Contests</h1>
          <p className="text-sm text-muted">LeetCode Weekly (Sun 8:00 AM) and Biweekly (alt. Sat 8:00 PM), plus Codeforces Div 2/3/4 + Educational.</p>
        </div>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  const now = nowMs();
  const [upcoming, past, upsolves, lastSync] = await Promise.all([
    db.contest.findMany({ where: { startTime: { gt: new Date(now - 2 * 3600e3) } }, orderBy: { startTime: "asc" }, take: 20 }),
    db.contest.findMany({ where: { participated: true, startTime: { lte: new Date(now) } }, orderBy: { startTime: "desc" }, take: 15 }),
    db.upsolve.findMany({ where: { status: "TODO" }, orderBy: { scheduledFor: "asc" }, include: { contest: { select: { name: true } } } }),
    db.syncLog.findFirst({ where: { ok: true, source: { in: ["LEETCODE", "CODEFORCES"] } }, orderBy: { id: "desc" } }),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SyncButton lastSync={lastSync?.finishedAt ? fmt(lastSync.finishedAt) : null} />
        <span className="flex-1" />
        <ContestReminders contests={upcoming.map((c) => ({ id: c.id, name: c.name, start: c.startTime.toISOString(), url: c.registerUrl ?? c.url }))} />
        <a className="btn" href="/api/contests/calendar.ics">
          Add all to calendar
        </a>
      </div>

      <section>
        <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Upcoming</h2>
        {!upcoming.length && <p className="text-sm text-muted">Nothing scheduled. Hit “Sync now”.</p>}
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {upcoming.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className={`text-xs ${c.platform === "LEETCODE" ? "text-warn" : "text-accent"}`}>{c.platform === "LEETCODE" ? "LC" : "CF"}</span>
                  <a href={c.url} target="_blank" rel="noreferrer" className="hover:underline">
                    {c.name}
                  </a>
                </div>
                <div className="text-xs text-muted">
                  {fmt(c.startTime)} IST · {rel(c.startTime, now)} · {Math.round(c.durationSec / 60)} min
                  {c.virtual && <span className="ml-2 text-warn">planned as virtual</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a className="btn btn-accent" href={c.registerUrl ?? c.url} target="_blank" rel="noreferrer">
                  Register
                </a>
                <a className="btn" href={`/api/contests/${c.id}/ics`} title="Calendar event with 24h and 1h alarms">
                  .ics
                </a>
              </div>
              <ContestFlags id={c.id} registered={c.registered} participated={c.participated} virtual={c.virtual} upcoming />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-faint">
          Registration is on the site itself (no auto-register; that would need your login cookies). Calendar alarms fire even when this app is closed; browser
          reminders only while it&apos;s open.
        </p>
      </section>

      {upsolves.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Upsolve queue ({upsolves.length})</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {upsolves.map((u) => (
              <UpsolveRow
                key={u.id}
                u={{
                  id: u.id,
                  title: u.title,
                  url: u.url,
                  editorialUrl: u.editorialUrl,
                  topics: parseJsonArray(u.topics),
                  difficulty: u.difficulty,
                  contest: u.contest.name,
                  due: fmt(u.scheduledFor).split(",")[0],
                }}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xs font-medium tracking-wide text-faint uppercase">Your contests</h2>
        {!past.length && <p className="text-sm text-muted">No contests yet. Your first rated contest is the next big step.</p>}
        {past.map((c) => {
          const a = c.analysisJson ? (JSON.parse(c.analysisJson) as ContestAnalysis) : null;
          const review = c.reviewMd ? (JSON.parse(c.reviewMd) as ContestReview) : null;
          const delta = c.ratingAfter != null && c.ratingBefore != null ? c.ratingAfter - c.ratingBefore : null;
          return (
            <details key={c.id} className="group rounded-xl border border-line bg-surface" open={past[0].id === c.id}>
              <summary className="flex flex-wrap items-baseline gap-x-3 px-4 py-3">
                <span className="flex-1">{c.name}</span>
                <span className="text-xs text-muted">{fmt(c.startTime).split(",")[0]}</span>
                <span className="font-mono text-xs">
                  {c.solved ?? "?"}/{c.totalProblems ?? a?.total ?? "?"}
                </span>
                <span className="font-mono text-xs text-muted">{c.rank ? `#${c.rank}` : "unranked"}</span>
                {delta != null && <span className={`font-mono text-xs ${delta >= 0 ? "text-accent" : "text-bad"}`}>{delta >= 0 ? `+${delta}` : delta}</span>}
              </summary>
              <div className="space-y-4 border-t border-line px-4 py-4 text-sm">
                {!a && <p className="text-muted">Not analyzed yet.</p>}
                {a && (
                  <>
                    <table className="w-full text-left text-xs">
                      <thead className="text-faint">
                        <tr>
                          <th className="py-1 font-normal">#</th>
                          <th className="font-normal">Problem</th>
                          <th className="font-normal">Result</th>
                          <th className="hidden font-normal sm:table-cell">Topics</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {a.problems.map((p) => (
                          <tr key={p.key}>
                            <td className="py-1.5 pr-2 font-mono text-faint">{p.label}</td>
                            <td className="pr-2">
                              <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">
                                {p.title}
                              </a>
                              {p.difficulty && <span className="ml-1 text-faint">{p.difficulty}</span>}
                            </td>
                            <td className="pr-2 whitespace-nowrap">
                              {p.solved ? <span className="text-accent">AC{p.minutesToSolve != null ? ` @${p.minutesToSolve}m` : ""}</span> : <span className="text-bad">unsolved</span>}
                              {p.verdicts.length > 0 && <span className="ml-1 text-warn">{p.verdicts.join(" ")}</span>}
                            </td>
                            <td className="hidden text-muted sm:table-cell">{p.topics.slice(0, 3).join(", ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {a.signals.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-5 text-muted">
                        {a.signals.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    )}
                    {a.dataGaps.map((g) => (
                      <p key={g} className="rounded-lg border border-warn/40 px-3 py-2 text-xs text-warn">
                        {g}
                      </p>
                    ))}
                    {a.comparison.avgSolvedBefore != null && (
                      <p className="text-xs text-faint">
                        Previous {a.comparison.prevContests} contests: avg {a.comparison.avgSolvedBefore} solved.
                      </p>
                    )}
                  </>
                )}
                {review ? (
                  <div className="rounded-lg bg-surface-2 p-3">
                    <div className="mb-1 text-xs tracking-wide text-faint uppercase">Maayu&apos;s review</div>
                    <p className="font-serif text-base">{review.headline}</p>
                    {review.wentWrong.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted">
                        {review.wentWrong.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2">
                      <span className="text-accent">Next contest fix:</span> {review.oneFix}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-faint">
                    {aiEnabled() ? "No AI review yet. Re-analyze to generate one." : <>AI review is off: <Link href="/connect" className="underline">connect Gemini</Link> to get Maayu&apos;s written review.</>}
                  </p>
                )}
                <Reanalyze id={c.id} />
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}
