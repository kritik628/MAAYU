import Link from "next/link";
import { Poster } from "@/components/posters/Poster";
import { istDayNumber, quoteIndexForDay } from "@/lib/quotes";
import { Suspense } from "react";
import { connection } from "next/server";
import { SyncButton } from "@/components/SyncButton";
import { db } from "@/lib/db";
import { getSheetStats } from "@/lib/dsa/queries";
import { daysUntil, nowMs } from "@/lib/time";
import { aiEnabled, type PlanNote } from "@/lib/ai/senior";
import { addDaysYmd, istMidnight, istYmd, mondayOf, yesterdaySummary } from "@/lib/planner/service";
import { notesForToday } from "@/lib/notebook/queries";
import { loadCalendar } from "@/lib/tests/calendar-db";
import { resumeRisk } from "@/lib/placement/service";
import { CheckInForm, PlanView, type CheckInDefaults } from "./today-ui";

export default function Home() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Today />
    </Suspense>
  );
}

/** IST time of day. */
function greeting(now: Date) {
  const h = (now.getUTCHours() + 5 + Math.floor((now.getUTCMinutes() + 30) / 60)) % 24;
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Late night";
}

const fmtTime = (d: Date) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

async function Today() {
  await connection();
  const now = new Date(nowMs());
  const today = istYmd(now);
  const date = istMidnight(today);
  const [profile, sheet, milestones, plan, roadmapCount, diagnostic, contestsToday, lastSync, nextContest] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 } }),
    getSheetStats(),
    db.milestone.groupBy({ by: ["status"], _count: true }),
    db.dailyPlan.findUnique({ where: { date }, include: { items: { orderBy: { order: "asc" } }, checkIn: true } }),
    db.roadmap.count(),
    db.diagnostic.findFirst({ where: { finishedAt: { not: null } } }),
    db.contest.findMany({ where: { startTime: { gte: date, lt: istMidnight(addDaysYmd(today, 1)) } } }),
    db.syncLog.findFirst({ where: { ok: true, source: "LEETCODE" }, orderBy: { id: "desc" } }),
    db.contest.findFirst({ where: { startTime: { gt: now } }, orderBy: { startTime: "asc" } }),
  ]);
  const daysLeft = profile ? daysUntil(profile.placementSeasonStart, now) : null;
  const unverified = milestones.filter((m) => m.status !== "VERIFIED").reduce((a, m) => a + m._count, 0);
  const pct = sheet.total ? Math.round((sheet.solved / sheet.total) * 100) : 0;

  const ci = plan?.checkIn;
  const y = !plan ? await yesterdaySummary(db, today) : null;
  const defaults: CheckInDefaults = {
    didYesterday: ci?.didYesterday ?? y?.text ?? "",
    hours: ci?.hoursAvailable ?? profile?.dailyHoursDefault ?? 4,
    energy: (ci?.energy as CheckInDefaults["energy"]) ?? "OK",
    blockers: ci?.blockers ?? "",
    contests: contestsToday.map((c) => ({ name: c.name, time: fmtTime(c.startTime) })),
    skipContest: contestsToday.some((c) => c.virtual),
  };
  const summary = plan?.summary ? (JSON.parse(plan.summary) as { notes: string[] }) : null;
  const note = plan?.explanation ? (JSON.parse(plan.explanation) as PlanNote) : null;
  const syncedAgo = lastSync?.finishedAt ? Math.round((now.getTime() - lastSync.finishedAt.getTime()) / 3600e3) : null;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now)}</p>
        <h1 className="mt-1 font-serif text-3xl leading-tight">
          {greeting(now)}{profile ? `, ${profile.name.split(" ")[0]}.` : "."} {daysLeft !== null && <span className="text-muted">{daysLeft} days to placement season.</span>}
        </h1>
      </header>

      <Poster index={quoteIndexForDay(istDayNumber(now.getTime()))} size="hero" label="Today's poster" />
      <p className="-mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-faint">
        <Link href="/calm" className="hover:text-ink">Need a minute? Quiet room →</Link>
        <Link href="/wall" className="hover:text-ink">Poster wall →</Link>
      </p>

      {!diagnostic && (
        <section className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">
          {roadmapCount ? "Your roadmap uses defaults from your profile." : "First time here?"} A{" "}
          <Link href="/diagnostic" className="text-ink underline">
            2-hour diagnostic
          </Link>{" "}
          (6 timed problems + a 12-question CS quiz) sets your real baseline, so the roadmap stops guessing.
        </section>
      )}

      {!plan ? (
        <>
          {syncedAgo === null || syncedAgo >= 3 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-faint">
              <span>{syncedAgo === null ? "Never synced." : `Last LeetCode sync ${syncedAgo} h ago.`} Sync first so yesterday is prefilled correctly.</span>
              <SyncButton lastSync={null} />
            </div>
          ) : null}
          <CheckInForm d={defaults} />
        </>
      ) : (
        <PlanView
          planId={plan.id}
          mode={plan.mode}
          notes={summary?.notes ?? []}
          note={note}
          aiOn={aiEnabled()}
          checkIn={defaults}
          items={plan.items.map((i) => ({
            id: i.id,
            kind: i.kind,
            title: i.title,
            url: i.url,
            minutes: i.minutes,
            detail: i.detail,
            status: i.status,
            section: i.section,
            carryCount: i.carryCount,
            taskId: i.taskId,
          }))}
        />
      )}

      {plan && <ReviseNotes />}
      <TestsToday />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card href="/dsa" title="A2Z sheet" big={`${pct}%`}>
          {sheet.solved}/{sheet.total} solved · {sheet.revised} revised
        </Card>
        <Card href="/barberbook" title="BarberBook claims" big={`${unverified}`}>
          resume claims not yet verified
        </Card>
        <Card href="/contests" title="Next contest" big={nextContest ? fmtTime(nextContest.startTime) : "—"}>
          {nextContest ? `${nextContest.name}, ${new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(nextContest.startTime)}` : "sync to load"}
          {nextContest && !nextContest.registered ? " · not registered" : ""}
        </Card>
      </div>
    </div>
  );
}

function Card({ href, title, big, children }: { href: string; title: string; big: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="block rounded-xl border border-line bg-surface p-4 transition hover:border-muted">
      <div className="text-xs tracking-wide text-faint uppercase">{title}</div>
      <div className="mt-1 font-serif text-3xl">{big}</div>
      <div className="text-sm text-muted">{children}</div>
    </Link>
  );
}

/** Notebook revise mode, surfaced on Today once there's a plan. */
async function ReviseNotes() {
  const r = await notesForToday(db);
  if (!r.topics.length) return null;
  const n = r.notes.length;
  return (
    <p className="text-sm text-muted">
      {n ? (
        <>
          <Link href="/notebook" className="text-ink underline">
            {n} note{n > 1 ? "s" : ""}
          </Link>{" "}
          to re-read for today ({r.topics.slice(0, 3).join(", ")}). Five minutes before you start.
        </>
      ) : (
        <>
          No notes yet for today&apos;s topics.{" "}
          <Link href={`/notebook/new?topic=${encodeURIComponent(r.topics[0])}`} className="text-ink underline">
            Start one for {r.topics[0]}
          </Link>{" "}
          when you finish today&apos;s first problem.
        </>
      )}
    </p>
  );
}

/** Tests due today (from the test calendar), and the Sunday review nudge. */
async function TestsToday() {
  const now = new Date();
  const [cal, weekly, risk, profile] = await Promise.all([
    loadCalendar(db, now),
    db.aiReview.findFirst({ where: { kind: "WEEKLY", refId: mondayOf(istYmd(now)) }, select: { id: true } }),
    resumeRisk(db),
    db.profile.findUnique({ where: { id: 1 }, select: { placementSeasonStart: true } }),
  ]);
  const tomorrow = addDaysYmd(cal.today, 1);
  const todays = cal.events.filter((e) => e.date === cal.today && e.kind !== "MOCK" && e.kind !== "COMPANY");
  const mock = cal.events.find((e) => e.date === cal.today && e.kind === "MOCK");
  const company = cal.events.filter((e) => e.kind === "COMPANY" && (e.date === cal.today || e.date === tomorrow));
  const sunday = new Date(`${cal.today}T00:00:00Z`).getUTCDay() === 0;
  const daysLeft = profile ? Math.ceil((profile.placementSeasonStart.getTime() - now.getTime()) / 86400e3) : 999;
  const claimWarn = risk && risk.unverified > 0 && daysLeft <= 45;
  if (!todays.length && !mock && !company.length && !claimWarn && !(sunday && !weekly)) return null;
  return (
    <div className="space-y-1 text-sm text-muted">
      {company.map((e) => (
        <p key={e.title} className="text-ink">
          {e.date === cal.today ? "Today" : "Tomorrow"}: {e.title}.{" "}
          {e.start.type === "link" && (
            <Link href={e.start.href} className="text-accent underline">
              Day-before checklist
            </Link>
          )}
        </p>
      ))}
      {todays.length > 0 && (
        <p>
          <Link href="/tests" className="text-ink underline">
            {todays.length} test{todays.length > 1 ? "s" : ""} today
          </Link>
          : {todays.map((e) => e.title + (e.overdue ? " (overdue)" : "")).join(", ")}.
        </p>
      )}
      {mock && (
        <p>
          <Link href="/mocks" className="text-ink underline">
            {mock.title}
          </Link>
          {mock.overdue ? " (overdue)" : ""}
          {mock.start.type === "link" ? ": with a real person this time (a senior, friend or peer platform)." : "."}
        </p>
      )}
      {claimWarn && (
        <p className="text-bad">
          {risk.unverified} resume claim{risk.unverified > 1 ? "s are" : " is"} still unverified with {daysLeft} days to go.{" "}
          <Link href="/placement/resume" className="underline">
            Fix or reword
          </Link>
          .
        </p>
      )}
      {sunday && !weekly && (
        <p>
          It&apos;s Sunday:{" "}
          <Link href="/progress" className="text-ink underline">
            run the weekly review
          </Link>{" "}
          (re-plan from your real pace, then Maayu&apos;s take on the week).
        </p>
      )}
    </div>
  );
}
