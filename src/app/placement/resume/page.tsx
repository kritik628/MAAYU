import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import type { ResumeCheck } from "@/lib/placement/core";
import type { ResumeReview } from "@/lib/ai/senior";
import { istYmd } from "@/lib/planner/service";
import { ResumeButtons, ResumeForm } from "../ui";

export default function ResumePage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

const TONE = { ok: "text-accent", info: "text-muted", warn: "text-warn", bad: "text-bad" } as const;
const ICON = { ok: "✓", info: "·", warn: "!", bad: "✕" } as const;

async function Content() {
  await connection();
  const versions = await db.resumeVersion.findMany({ orderBy: { createdAt: "desc" }, take: 5 });
  const latest = versions[0];
  const check = latest ? (JSON.parse(latest.checkJson) as ResumeCheck) : null;
  const review = latest?.reviewJson ? (JSON.parse(latest.reviewJson) as ResumeReview) : null;
  const order = { bad: 0, warn: 1, info: 2, ok: 3 };

  return (
    <div className="space-y-5">
      {latest && check && (
        <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="flex-1 font-medium">Check of {istYmd(latest.createdAt)} · {check.words} words</h2>
            <ResumeButtons id={latest.id} hasReview={!!review} />
          </div>
          <div>
            <h3 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">BarberBook claims vs verified milestones</h3>
            <ul className="space-y-2 text-sm">
              {[...check.claims].sort((a, b) => order[a.level] - order[b.level]).map((c) => (
                <li key={c.key} className="flex gap-2">
                  <span className={`w-4 shrink-0 font-mono ${TONE[c.level]}`} aria-hidden>{ICON[c.level]}</span>
                  <div>
                    <div>
                      {c.milestone} <span className="text-xs text-faint">· {c.status.replace("_", " ").toLowerCase()}</span>
                    </div>
                    <div className={`text-xs ${TONE[c.level]}`}>{c.message}</div>
                    {c.line && <div className="mt-0.5 text-xs text-faint">Resume line: “{c.line}”</div>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-faint">
              Verify milestones with evidence on <Link href="/barberbook" className="underline">BarberBook</Link>, then re-check.
            </p>
          </div>
          {check.lints.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">General</h3>
              <ul className="space-y-1 text-sm">
                {check.lints.map((l) => (
                  <li key={l.message} className={TONE[l.level]}>{l.message}</li>
                ))}
              </ul>
            </div>
          )}
          {review && (
            <div className="space-y-3 border-t border-line pt-3">
              <h3 className="text-xs font-medium tracking-wide text-faint uppercase">AI review{latest.reviewModel ? ` · ${latest.reviewModel}` : ""}</h3>
              <p className="text-sm">{review.summary}</p>
              {review.risky.length > 0 && (
                <div className="text-sm">
                  <div className="text-xs text-bad">Will be probed, can&apos;t back yet</div>
                  <ul className="list-disc pl-5">{review.risky.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              )}
              {review.bulletFixes.length > 0 && (
                <ul className="space-y-3 text-sm">
                  {review.bulletFixes.map((b) => (
                    <li key={b.line} className="space-y-0.5">
                      <div className="text-faint line-through">{b.line}</div>
                      <div>{b.rewrite}</div>
                      <div className="text-xs text-muted">{b.issue}</div>
                    </li>
                  ))}
                </ul>
              )}
              {review.missing.length > 0 && (
                <div className="text-sm">
                  <div className="text-xs text-faint">Worth adding</div>
                  <ul className="list-disc pl-5">{review.missing.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-medium">{latest ? "New version" : "Your resume"}</h2>
        <ResumeForm initial={latest?.text ?? ""} />
      </section>

      {versions.length > 1 && (
        <p className="text-xs text-faint">Earlier versions: {versions.slice(1).map((v) => istYmd(v.createdAt)).join(", ")}</p>
      )}
    </div>
  );
}
