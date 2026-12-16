import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { loadCalendar } from "@/lib/tests/calendar-db";
import { csScores, QUIZ_SUBJECTS } from "@/lib/tests/cs";
import { OA_FORMATS, seedQuizBank } from "@/lib/tests/service";
import { diffDays, type CalendarEvent } from "@/lib/tests/calendar";
import { aiEnabled } from "@/lib/ai/senior";
import { StartButton } from "./ui";

export const metadata = { title: "Tests · Maayu" };

const dayLabel = (ymd: string, today: string) => {
  const d = diffDays(ymd, today);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
};
const KIND: Record<CalendarEvent["kind"], string> = { STEP: "step test", MIXED: "mixed", QUIZ: "quiz", REVIEW: "review", OA: "OA sim", MOCK: "mock", COMPANY: "company" };
const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d);

export default function TestsPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="flex-1 text-xs font-medium tracking-wide text-faint uppercase">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

async function Content() {
  await connection();
  await seedQuizBank(db); // idempotent: built-in questions so quizzes work without AI
  const now = new Date();
  const [cal, cs, bank, due, quizzes, tests, oas] = await Promise.all([
    loadCalendar(db, now),
    csScores(db),
    db.quizItem.groupBy({ by: ["subject"], _count: { _all: true } }),
    db.quizItem.groupBy({ by: ["subject"], where: { nextReviewAt: { lte: now } }, _count: { _all: true } }),
    db.quizAttempt.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, take: 8 }),
    db.stepTest.findMany({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, take: 8, include: { step: { select: { title: true } } } }),
    db.oaSim.findMany({ orderBy: { startedAt: "desc" }, take: 6 }),
  ]);
  const ai = aiEnabled();
  const byDate = new Map<string, CalendarEvent[]>();
  for (const e of cal.events) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const daysLeft = diffDays(cal.seasonStart, cal.today);
  const dueTotal = due.reduce((a, d) => a + d._count._all, 0);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-serif text-2xl">Tests</h1>
        <p className="text-sm text-muted">
          {daysLeft} days to the season · OA simulations {cal.oaWindowOpen ? "are on (last 6 weeks)" : `start ${dayLabel(cal.oaWindowStart, cal.today)}`}. Every result feeds your learning-speed model, readiness score and the next re-plan.
        </p>
      </header>

      <Card title="Coming up (4 weeks)">
        {cal.events.length ? (
          <ol className="space-y-4">
            {[...byDate].map(([date, evs]) => (
              <li key={date}>
                <div className={`mb-1 text-xs ${date === cal.today ? "text-accent" : "text-faint"}`}>{dayLabel(date, cal.today)}</div>
                <ul className="divide-y divide-line">
                  {evs.map((e, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                      <span className="w-16 shrink-0 font-mono text-[11px] text-faint uppercase">{KIND[e.kind]}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm">
                          {e.title}
                          {e.overdue && <span className="ml-2 text-xs text-warn">overdue</span>}
                        </div>
                        <div className="text-xs text-muted">{e.detail}</div>
                      </div>
                      {e.kind === "COMPANY" ? (
                        <StartButton start={e.start} />
                      ) : (
                        <StartButton start={e.start} label={e.start.type === "link" ? e.start.label : date === cal.today ? "Start" : "Start early"} accent={date === cal.today} />
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">
            Nothing scheduled yet. Tests appear as you go: step tests from your <Link href="/roadmap" className="text-accent hover:underline">roadmap</Link>, quizzes once you start a CS subject, a mixed test every 2 weeks, OA simulations in the last 6 weeks.
          </p>
        )}
      </Card>

      <Card title="Concept quizzes" right={dueTotal > 0 ? <StartButton start={{ type: "quiz", subject: "REVIEW" }} label={`Review ${dueTotal} due`} accent /> : undefined}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {Object.entries(QUIZ_SUBJECTS).map(([k, label]) => {
            const n = bank.find((b) => b.subject === k)?._count._all ?? 0;
            const d = due.find((b) => b.subject === k)?._count._all ?? 0;
            return (
              <li key={k} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm">{label}</div>
                  <div className="text-xs text-muted">
                    accuracy {pct(cs[k])} · {n} in bank{d ? ` · ${d} due` : ""}
                  </div>
                </div>
                <StartButton start={{ type: "quiz", subject: k }} label="Quiz" />
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-faint">
          {ai
            ? "Maayu writes fresh questions each time (focused on what you've studied and got wrong before) and grades short answers."
            : <>AI is off: quizzes use the built-in bank and you self-grade short answers. {" "}<Link href="/connect" className="underline">connect Gemini</Link> for fresh questions and grading.</>}{" "}
          Wrong answers come back in 3 days, then 7, 21…
        </p>
      </Card>

      <Card title="OA simulations">
        <div className="grid gap-3 md:grid-cols-2">
          {(Object.keys(OA_FORMATS) as (keyof typeof OA_FORMATS)[]).map((k) => {
            const f = OA_FORMATS[k];
            const total = f.dsaMinutes + f.sections.reduce((a, s) => a + s.minutes, 0);
            return (
              <div key={k} className="space-y-2 rounded-lg border border-line p-3">
                <div className="flex items-baseline gap-2">
                  <span className="flex-1 font-medium">{f.label}</span>
                  <span className="text-xs text-faint">{total} min</span>
                </div>
                <p className="text-xs text-muted">{f.note}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <StartButton start={{ type: "oa", oa: k }} label={cal.oaWindowOpen ? "Start simulation" : "Start early"} accent={cal.oaWindowOpen} />
                  <Link
                    href={`/mentor?q=${encodeURIComponent(k === "AMAZON" ? "Amazon SDE-1 / intern OA ka current format kya hai India mein? Search karke batao, recent experiences ke saath." : "Indian banks/fintech (Goldman, JPMorgan, Morgan Stanley, etc.) ke SDE OA ka current format kya hai? Search karke batao.")}`}
                    className="text-xs text-accent hover:underline"
                  >
                    Check the current format with Maayu →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
        {!cal.oaWindowOpen && <p className="mt-2 text-xs text-faint">Recommended from {dayLabel(cal.oaWindowStart, cal.today)} (6 weeks before the season). Earlier, topic coverage matters more than OA practice.</p>}
      </Card>

      <Card title="History">
        {quizzes.length + tests.length + oas.length === 0 ? (
          <p className="text-sm text-muted">No tests taken yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {[
              ...quizzes.map((q) => ({ at: q.finishedAt!, href: `/tests/quiz/${q.id}`, kind: "quiz", title: q.subject === "REVIEW" ? "Quiz review" : `${QUIZ_SUBJECTS[q.subject] ?? q.subject} quiz`, score: q.score })),
              ...tests.map((t) => ({ at: t.finishedAt!, href: `/revise/test/${t.id}`, kind: t.kind === "MIXED" ? "mixed" : "step test", title: t.step?.title ?? "Mixed revision test", score: t.score })),
              ...oas.map((o) => ({ at: o.finishedAt ?? o.startedAt, href: `/tests/oa/${o.id}`, kind: "OA sim", title: `${OA_FORMATS[o.kind as keyof typeof OA_FORMATS]?.label ?? o.kind}${o.finishedAt ? "" : " (in progress)"}`, score: o.score })),
            ]
              .sort((a, b) => b.at.getTime() - a.at.getTime())
              .slice(0, 12)
              .map((h) => (
                <li key={h.href}>
                  <Link href={h.href} className="flex items-baseline gap-3 py-2 hover:bg-surface-2">
                    <span className="w-16 shrink-0 font-mono text-[11px] text-faint uppercase">{h.kind}</span>
                    <span className="flex-1">{h.title}</span>
                    <span className="font-mono text-xs">{pct(h.score)}</span>
                    <span className="w-14 text-right text-xs text-faint">{when(h.at)}</span>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
