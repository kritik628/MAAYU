import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Markdown } from "@/components/Markdown";
import { aiEnabled } from "@/lib/ai/senior";
import { eligibility } from "@/lib/placement/core";
import { checklistFor } from "@/lib/placement/service";
import { istYmd } from "@/lib/planner/service";
import { daysUntil, nowMs } from "@/lib/time";
import { MOCK_KINDS, companyBoost, type MockKind } from "@/lib/mocks/core";
import { StartMockButton } from "../../mocks/ui";
import { CheckItem, CompanyForm, ResearchButton } from "../ui";

export default function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  const c = Number.isInteger(id) ? await db.targetCompany.findUnique({ where: { id }, include: { mocks: { where: { status: "DONE" }, orderBy: { finishedAt: "desc" } } } }) : null;
  if (!c) notFound();
  const now = new Date(nowMs());
  const profile = await db.profile.findUnique({ where: { id: 1 }, select: { cgpa: true } });
  const elig = eligibility(profile?.cgpa ?? null, c.cgpaCutoff);
  const sources = JSON.parse(c.sourcesJson ?? "[]") as { url: string; title: string }[];
  const ticked = JSON.parse(c.checklistJson ?? "{}") as Record<string, string[]>;
  const events = (
    [
      [c.oaAt, "OA"],
      [c.interviewAt, "INTERVIEW"],
    ] as const
  ).filter((e): e is [Date, "OA" | "INTERVIEW"] => !!e[0] && e[0].getTime() > now.getTime() - 86400e3);
  const lists = await Promise.all(events.map(async ([at, ev]) => ({ at, ev, key: `${ev}:${istYmd(at)}`, items: await checklistFor(db, c.id, ev) })));
  const boost = companyBoost(c.name, c.tier);
  const suggested = (Object.entries(boost) as [MockKind, number][]).sort((a, b) => b[1] - a[1]).map(([k]) => k);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs text-faint"><Link href="/placement" className="hover:underline">Companies</Link></p>
        <h2 className="font-serif text-2xl">{c.name}</h2>
        <p className="text-sm text-muted">
          {c.avgCtcLpa ? `~${c.avgCtcLpa} LPA · ` : ""}
          CGPA cutoff {c.cgpaCutoff ?? "unknown"}
          {elig === "NOT_ELIGIBLE" && <span className="text-bad"> · your CGPA is below it</span>}
          {elig === "BORDERLINE" && <span className="text-warn"> · you&apos;re just above it</span>}
          {elig === "ELIGIBLE" && <span className="text-accent"> · you clear it</span>}
        </p>
      </div>

      {lists.map((l) => {
        const done = new Set(ticked[l.key] ?? []);
        const d = daysUntil(l.at, now);
        return (
          <section key={l.key} className={`rounded-xl border bg-surface p-4 ${d <= 1 ? "border-accent/50" : "border-line"}`}>
            <h3 className="mb-1 font-medium">
              Day-before checklist: {l.ev === "OA" ? "OA" : "interview"} on {fmt(l.at)}
            </h3>
            <p className="mb-3 text-xs text-faint">{done.size}/{l.items.length} done{d > 1 ? ` · ${d} days to go, most of this is for the evening before` : ""}</p>
            <ul className="space-y-2 text-sm">
              {l.items.map((it) => (
                <CheckItem key={it.key} id={c.id} eventKey={l.key} item={it.key} text={it.text} href={it.href} done={done.has(it.key)} />
              ))}
            </ul>
          </section>
        );
      })}

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-baseline gap-3">
          <h3 className="flex-1 font-medium">OA and interview pattern</h3>
          {c.researchedAt && <span className="text-xs text-faint">researched {istYmd(c.researchedAt)}</span>}
          <ResearchButton id={c.id} again={!!c.processNotes} />
        </div>
        {c.processNotes ? (
          <>
            <Markdown>{c.processNotes}</Markdown>
            {sources.length > 0 && (
              <details className="mt-3 text-xs">
                <summary className="cursor-pointer text-faint">Sources ({sources.length})</summary>
                <ul className="mt-1 space-y-1">
                  {sources.map((s) => (
                    <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{s.title || s.url}</a></li>
                  ))}
                </ul>
              </details>
            )}
            <p className="mt-2 text-xs text-faint">Web reports vary by year and campus. Check with the placement cell and seniors.</p>
          </>
        ) : (
          <p className="text-sm text-muted">
            {aiEnabled() ? "Senior searches recent interview experiences and summarises the OA, rounds and frequently asked questions, with sources." : "Research needs an AI key in .env. You can write notes from seniors below in the meantime."}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="mb-3 font-medium">Mocks for {c.name}</h3>
        <div className="flex flex-wrap gap-2">
          {suggested.map((k) => (
            <StartMockButton key={k} kind={k} companyId={c.id} label={`${MOCK_KINDS[k].label}`} />
          ))}
        </div>
        {c.mocks.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {c.mocks.map((m) => (
              <li key={m.id}>
                <Link href={`/mocks/${m.id}`} className="hover:underline">
                  {istYmd(m.finishedAt!)} · {MOCK_KINDS[m.kind as MockKind].label} · {m.overall == null ? "—" : `${Math.round(m.overall * 100)}%`}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="mb-3 font-medium">Tracker</h3>
        <CompanyForm
          c={{ id: c.id, status: c.status, role: c.role, cgpaCutoff: c.cgpaCutoff, eligibility: c.eligibility, oaAt: c.oaAt?.toISOString() ?? null, interviewAt: c.interviewAt?.toISOString() ?? null, myNotes: c.myNotes, processNotes: c.processNotes }}
        />
      </section>
    </div>
  );
}
