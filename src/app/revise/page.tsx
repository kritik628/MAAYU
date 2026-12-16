import { Suspense } from "react";
import { getRevisionState } from "@/lib/revision/queries";
import { daysUntil } from "@/lib/time";
import { RevisionSession, StepTestButton } from "./ui";

export const metadata = { title: "Revise · Senior" };

export default function RevisePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-2xl">Revision sprint</h1>
        <p className="text-sm text-muted">
          Step by step through A2Z. Write the approach from memory first (timer on, links hidden), then code it, then be honest: recalled, partial or forgot.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const s = await getRevisionState();
  const wanted = Number((await searchParams).id);
  // Opened from today's plan: that problem first (if it's in the queue)
  const next = s.queue.find((q) => q.id === wanted) ?? s.queue[0] ?? null;
  const sprintDay = s.sprintStartedAt ? -daysUntil(new Date(s.sprintStartedAt)) + 1 : null;
  const currentStep = s.steps.find((x) => x.neverRevised.length > 0) ?? null;
  const total7 = s.last7.RECALLED + s.last7.PARTIAL + s.last7.FORGOT;

  return (
    <>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Due today" value={s.dueCount} />
        <Stat label="Never revised" value={s.neverCount} warn={s.neverCount > 0} />
        <Stat label="Sprint day" value={sprintDay ? `${sprintDay} / ~21` : "not started"} />
        <Stat label="Recall, last 7 days" value={total7 ? `${Math.round((s.last7.RECALLED / total7) * 100)}%` : "—"} sub={total7 ? `${s.last7.RECALLED}✓ ${s.last7.PARTIAL}~ ${s.last7.FORGOT}✗` : undefined} />
      </section>

      {next ? (
        <RevisionSession key={next.id} item={next} remaining={s.queue.length} />
      ) : (
        <section className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          Nothing to revise right now. Solved problems land here (never revised, or due by the 3 → 7 → 21 day schedule). Sync LeetCode or tick problems on the
          A2Z sheet.
        </section>
      )}

      <section>
        <h2 className="mb-2 text-xs font-medium tracking-wide text-faint uppercase">Step by step</h2>
        <div className="divide-y divide-line rounded-xl border border-line bg-surface">
          {s.steps.map((st) => {
            const allRevised = st.solved > 0 && st.neverRevised.length === 0;
            const isCurrent = currentStep?.stepId === st.stepId;
            return (
              <details key={st.stepId} className="group px-4 py-2.5">
                <summary className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="w-5 text-right font-mono text-xs text-faint">{st.order}</span>
                  <span className={`flex-1 ${isCurrent ? "text-ink" : "text-muted"}`}>
                    {st.title}
                    {isCurrent && <span className="ml-2 text-xs text-accent">current</span>}
                  </span>
                  <span className="font-mono text-xs text-muted" title="revised / solved / total">
                    {st.revised}/{st.solved}/{st.total}
                  </span>
                  {st.neverRevised.length > 0 && <span className="text-xs text-warn">{st.neverRevised.length} never revised</span>}
                  {st.due > 0 && <span className="text-xs text-accent">{st.due} due</span>}
                  {st.lastTest && <span className="text-xs text-faint">test {Math.round((st.lastTest.score ?? 0) * 100)}%</span>}
                </summary>
                <div className="mt-2 space-y-2 pl-8 text-sm">
                  {st.neverRevised.length > 0 && (
                    <p className="text-muted">
                      Never revised: {st.neverRevised.slice(0, 30).map((p) => p.title).join(" · ")}
                      {st.neverRevised.length > 30 ? ` · +${st.neverRevised.length - 30} more` : ""}
                    </p>
                  )}
                  {allRevised ? (
                    <StepTestButton stepId={st.stepId} unseen={st.unseen} />
                  ) : (
                    <p className="text-xs text-faint">Step test unlocks once every solved problem here is revised once.</p>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="text-xs text-faint">{label}</div>
      <div className={`font-serif text-2xl ${warn ? "text-warn" : ""}`}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}
