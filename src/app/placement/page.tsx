import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { eligibility, STATUSES, STATUS_LABEL, type Eligibility } from "@/lib/placement/core";
import { resumeRisk } from "@/lib/placement/service";
import { daysUntil, nowMs } from "@/lib/time";
import { StatusSelect } from "./ui";

const ELIG: Record<Eligibility, { label: string; tone: string }> = {
  ELIGIBLE: { label: "eligible", tone: "text-accent" },
  BORDERLINE: { label: "just above cutoff", tone: "text-warn" },
  NOT_ELIGIBLE: { label: "below cutoff", tone: "text-bad" },
  UNKNOWN: { label: "", tone: "text-faint" },
};
const TIER: Record<string, string> = { AMAZON: "Primary", PRODUCT: "Product", FINTECH: "Fintech", STARTUP: "Startup" };
const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

export default function PlacementPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  const now = new Date(nowMs());
  const [companies, profile, risk] = await Promise.all([
    db.targetCompany.findMany({ orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] }),
    db.profile.findUnique({ where: { id: 1 }, select: { cgpa: true, placementSeasonStart: true } }),
    resumeRisk(db),
  ]);
  const cgpa = profile?.cgpa ?? null;
  const daysLeft = profile ? daysUntil(profile.placementSeasonStart, now) : null;
  const counts = Object.fromEntries(STATUSES.map((s) => [s, companies.filter((c) => c.status === s).length]));
  const upcoming = companies
    .flatMap((c) => [
      c.oaAt && c.oaAt >= now ? { c, at: c.oaAt, what: "OA" } : null,
      c.interviewAt && c.interviewAt >= now ? { c, at: c.interviewAt, what: "Interview" } : null,
    ])
    .filter((x): x is { c: (typeof companies)[number]; at: Date; what: string } => !!x)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 text-sm">
        {STATUSES.map((s) => (
          <span key={s} className="rounded-full border border-line px-3 py-1">
            {STATUS_LABEL[s]} <span className="font-mono">{counts[s]}</span>
          </span>
        ))}
      </div>

      {cgpa == null && (
        <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          Add your CGPA on <Link href="/profile" className="text-accent underline">Profile</Link> to see which companies you clear.
        </p>
      )}
      {risk && risk.unverified > 0 && daysLeft != null && daysLeft <= 60 && (
        <p className="rounded-xl border border-bad/40 bg-surface p-3 text-sm text-bad">
          {risk.unverified} claim{risk.unverified > 1 ? "s" : ""} on your resume {risk.unverified > 1 ? "aren't" : "isn't"} verified yet{risk.notStarted ? ` (${risk.notStarted} not even started)` : ""}, with {daysLeft} days to the season.{" "}
          <Link href="/placement/resume" className="underline">See which</Link>
        </p>
      )}

      {upcoming.length > 0 && (
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Coming up</h2>
          <ul className="space-y-1 text-sm">
            {upcoming.slice(0, 6).map((u) => (
              <li key={`${u.c.id}${u.what}`} className="flex gap-3">
                <span className="w-36 shrink-0 text-muted">{fmt(u.at)}</span>
                <Link href={`/placement/${u.c.id}`} className="flex-1 hover:underline">
                  {u.c.name} {u.what}
                </Link>
                <span className="text-xs text-faint">{Math.max(0, daysUntil(u.at, now))}d · checklist</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-faint">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-normal">Company</th>
              <th className="px-3 py-2 font-normal">CTC</th>
              <th className="px-3 py-2 font-normal">CGPA cutoff</th>
              <th className="px-3 py-2 font-normal">Next date</th>
              <th className="px-3 py-2 font-normal">Process</th>
              <th className="px-3 py-2 font-normal">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {companies.map((c) => {
              const e = ELIG[eligibility(cgpa, c.cgpaCutoff)];
              const next = [c.oaAt, c.interviewAt].filter((d): d is Date => !!d && d >= now).sort((a, b) => a.getTime() - b.getTime())[0];
              return (
                <tr key={c.id} className={c.status === "REJECTED" ? "opacity-60" : ""}>
                  <td className="px-3 py-2">
                    <Link href={`/placement/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                    <div className="text-xs text-faint">{TIER[c.tier] ?? c.tier}{c.role ? ` · ${c.role}` : ""}</div>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{c.avgCtcLpa ? `${c.avgCtcLpa} L` : "—"}</td>
                  <td className="px-3 py-2">
                    {c.cgpaCutoff ?? <span className="text-faint">?</span>} <span className={`text-xs ${e.tone}`}>{e.label}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">{next ? fmt(next) : <span className="text-faint">—</span>}</td>
                  <td className="px-3 py-2 text-xs">{c.researchedAt ? <span className="text-accent">researched</span> : <Link href={`/placement/${c.id}`} className="text-faint hover:underline">research</Link>}</td>
                  <td className="px-3 py-2"><StatusSelect id={c.id} status={c.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-faint">Add or remove companies on <Link href="/profile" className="underline">Profile</Link>. Open a company for its process notes, dates and day-before checklist.</p>
    </div>
  );
}
