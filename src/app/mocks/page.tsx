import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { aiEnabled } from "@/lib/ai/senior";
import { MOCK_KINDS, mocksPerWeek, type MockKind } from "@/lib/mocks/core";
import { loadMockSchedule } from "@/lib/mocks/schedule-db";
import { istYmd } from "@/lib/planner/service";
import { nowMs } from "@/lib/time";
import { FollowUpToggle, HumanMockForm, RoundPicker, StartMockButton } from "./ui";

export const metadata = { title: "Mocks · Jaanu" };

const day = (ymd: string, today: string) => {
  const d = Math.round((Date.parse(ymd) - Date.parse(today)) / 86400e3);
  if (d <= 0) return "Today";
  if (d === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
};
const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);

export default function MocksPage() {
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
  const [sched, mocks, companies, followUps, active] = await Promise.all([
    loadMockSchedule(db),
    db.mockInterview.findMany({ orderBy: { startedAt: "desc" }, take: 30, include: { company: { select: { name: true } } } }),
    db.targetCompany.findMany({ orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true } }),
    db.followUp.findMany({ where: { OR: [{ status: "OPEN" }, { doneAt: { gte: new Date(nowMs() - 7 * 86400e3) } }] }, orderBy: { createdAt: "desc" } }),
    db.mockInterview.findFirst({ where: { status: "ACTIVE", mode: "AI" } }),
  ]);
  const daysLeft = Math.round((Date.parse(sched.seasonStart) - Date.parse(sched.today)) / 86400e3);
  const perWeek = mocksPerWeek(daysLeft);
  const done = mocks.filter((m) => m.status === "DONE");
  const last: Partial<Record<MockKind, { score: number | null; date: string }>> = {};
  for (const m of done) if (!last[m.kind as MockKind]) last[m.kind as MockKind] = { score: m.overall, date: istYmd(m.finishedAt!) };
  const next = sched.slots[0];
  const finalMonth = daysLeft <= 28;
  const ai = aiEnabled();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-serif text-2xl">Mock interviews</h1>
        <p className="text-sm text-muted">
          {done.length} done ({done.filter((m) => m.mode === "HUMAN").length} with real people) · {daysLeft} days to the season, so{" "}
          {perWeek < 1 ? "one every two weeks for now" : `${perWeek} a week`}
          {daysLeft > 28 ? "; 3 a week in the final month." : "."}
        </p>
      </header>

      {active && (
        <p className="rounded-xl border border-accent/40 bg-surface p-3 text-sm">
          A mock is in progress:{" "}
          <Link href={`/mocks/${active.id}`} className="text-accent underline">
            {MOCK_KINDS[active.kind as MockKind].label}
          </Link>
          . Finish or abandon it before starting another.
        </p>
      )}

      {(finalMonth || daysLeft <= 42) && sched.humansRecent === 0 && (
        <p className="rounded-xl border border-warn/40 bg-surface p-3 text-sm text-warn">
          No mock with a real person in the last 2 weeks. AI mocks don&apos;t replace the pressure of a person watching you code. Ask a senior or a friend, or use a peer mock platform, then log it below.
        </p>
      )}

      <Card title="Next up">
        {next ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-faint">{day(next.date, sched.today)}{next.overdue ? " · overdue" : ""}</div>
              <div>
                {MOCK_KINDS[next.kind].label}
                {next.company ? ` · for ${next.company}` : ""}
                {next.human ? " · with a real person" : ""}
              </div>
            </div>
            {!next.human && <StartMockButton key={`${next.date}${next.kind}`} kind={next.kind} companyId={next.companyId} accent label="Start now" />}
          </div>
        ) : (
          <p className="text-sm text-muted">Nothing scheduled before the season.</p>
        )}
        {sched.slots.length > 1 && (
          <ul className="mt-3 space-y-1 border-t border-line pt-2 text-sm text-muted">
            {sched.slots.slice(1, 6).map((s, i) => (
              <li key={i}>
                <span className="inline-block w-28 text-xs text-faint">{day(s.date, sched.today)}</span>
                {MOCK_KINDS[s.kind].label}
                {s.company ? ` · ${s.company}` : ""}
                {s.human ? " · real person" : ""}
              </li>
            ))}
          </ul>
        )}
        {!ai && <p className="mt-2 text-xs text-warn">AI mocks need Gemini: <Link href="/connect" className="underline">connect Gemini</Link>. Mocks with real people can be logged without it.</p>}
      </Card>

      {followUps.length > 0 && (
        <Card title="Follow-ups from mocks">
          <ul className="space-y-2 text-sm">
            {followUps.map((f) => (
              <li key={f.id} className="flex items-start gap-2">
                <FollowUpToggle id={f.id} done={f.status === "DONE"} />
                <div className={f.status === "DONE" ? "text-faint line-through" : ""}>
                  {f.title}
                  {f.detail && <span className="text-muted"> · {f.detail}</span>}
                  {f.mockId && (
                    <Link href={`/mocks/${f.mockId}`} className="ml-2 text-xs text-faint hover:underline">from mock</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-faint">Open follow-ups go into your daily plan (one a day), and tick off here or on Today.</p>
        </Card>
      )}

      <Card title="Start a round">
        <RoundPicker companies={companies} last={last} />
      </Card>

      <Card title="Log a mock with a real person">
        <HumanMockForm companies={companies} today={sched.today} />
      </Card>

      <Card title="History">
        {mocks.length ? (
          <ul className="divide-y divide-line text-sm">
            {mocks.map((m) => (
              <li key={m.id}>
                <Link href={`/mocks/${m.id}`} className="flex items-baseline gap-3 py-2 hover:bg-surface-2">
                  <span className="w-24 shrink-0 text-xs text-faint">{istYmd(m.startedAt)}</span>
                  <span className="flex-1">
                    {MOCK_KINDS[m.kind as MockKind].label}
                    {m.company ? ` · ${m.company.name}` : ""}
                    {m.mode === "HUMAN" ? <span className="text-xs text-faint"> · real person</span> : null}
                  </span>
                  <span className="font-mono text-xs">{m.status === "DONE" ? pct(m.overall) : m.status.toLowerCase()}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No mocks yet.</p>
        )}
      </Card>
    </div>
  );
}
