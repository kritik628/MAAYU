import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { daysUntil, nowMs } from "@/lib/time";
import { ensureMilestoneTasks } from "@/lib/planner/service";
import { AddTask, TaskRow, VerifyForm } from "./ui";

export const metadata = { title: "BarberBook · Senior" };

const STATUS_STYLE: Record<string, string> = {
  NOT_STARTED: "text-faint",
  IN_PROGRESS: "text-warn",
  DONE: "text-ink",
  VERIFIED: "text-accent",
};

export default function BarberBookPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  await ensureMilestoneTasks(db);
  const [project, profile] = await Promise.all([
    db.project.findFirst({
      include: { milestones: { orderBy: { sortOrder: "asc" }, include: { tasks: { orderBy: { order: "asc" } }, questions: { orderBy: { id: "asc" } } } } },
    }),
    db.profile.findUnique({ where: { id: 1 } }),
  ]);
  if (!project) return <p className="text-muted">No project seeded. Run npm run db:seed.</p>;
  const daysLeft = profile ? daysUntil(profile.placementSeasonStart, new Date(nowMs())) : null;
  const ms = project.milestones;
  const unverified = ms.filter((m) => m.status !== "VERIFIED");
  const leftMin = ms.flatMap((m) => m.tasks).filter((t) => !t.done).reduce((a, t) => a + t.estMinutes, 0);
  const urgent = daysLeft !== null && daysLeft <= 42 && unverified.length > 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl">{project.name}</h1>
        <p className="text-sm text-muted">
          Every line here is a resume claim. It only counts once it&apos;s <span className="text-accent">verified</span>: a commit/PR link plus evidence.
          {project.repoUrl && (
            <>
              {" "}
              <a href={project.repoUrl} target="_blank" rel="noreferrer" className="underline">
                repo
              </a>
            </>
          )}
        </p>
      </header>

      <section className={`rounded-xl border p-4 text-sm ${urgent ? "border-bad text-bad" : "border-line bg-surface"}`}>
        {unverified.length === 0 ? (
          <span className="text-accent">All claims verified. The resume is honest.</span>
        ) : (
          <>
            <span className={urgent ? "" : "text-ink"}>
              {unverified.length} of {ms.length} claims unverified
            </span>
            <span className={urgent ? "" : "text-muted"}>
              {" "}
              · ~{Math.round(leftMin / 60)} h of planned work left
              {daysLeft !== null && ` · ${daysLeft} days to placement season`}.
              {urgent
                ? " Under 6 weeks left: anything not verified by then comes off the resume, or you defend a claim you can't prove."
                : " The planner schedules these tasks in your daily plan; verify each one as soon as it's done."}
            </span>
          </>
        )}
      </section>

      <ol className="space-y-3">
        {ms.map((m, i) => {
          const done = m.tasks.filter((t) => t.done).length;
          return (
            <li key={m.id}>
              <details className="rounded-xl border border-line bg-surface" open={m.status === "IN_PROGRESS" || (m.status === "NOT_STARTED" && ms.findIndex((x) => x.status === "NOT_STARTED") === i)}>
                <summary className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3">
                  <span className="font-mono text-xs text-faint">{i + 1}</span>
                  <span className="flex-1">{m.title}</span>
                  {m.tasks.length > 0 && <span className="font-mono text-xs text-muted">{done}/{m.tasks.length} tasks</span>}
                  <span className={`text-xs ${STATUS_STYLE[m.status]}`}>{m.status.replace("_", " ").toLowerCase()}</span>
                </summary>
                <div className="space-y-4 border-t border-line px-4 py-4 text-sm">
                  <div>
                    <div className="text-xs text-faint">Resume claim</div>
                    <p>{m.resumeClaim}</p>
                    <div className="mt-2 text-xs text-faint">Verified when</div>
                    <p className="text-muted">{m.acceptance}</p>
                  </div>
                  {m.tasks.length > 0 && (
                    <div>
                      <div className="text-xs text-faint">Tasks (the planner puts these in your day)</div>
                      <ul>
                        {m.tasks.map((t) => (
                          <TaskRow key={t.id} t={t} />
                        ))}
                      </ul>
                      <AddTask milestoneId={m.id} />
                    </div>
                  )}
                  <div>
                    <div className="mb-1 text-xs text-faint">Evidence</div>
                    {m.status === "DONE" || m.status === "VERIFIED" || m.status === "IN_PROGRESS" ? (
                      <VerifyForm milestoneId={m.id} verified={m.status === "VERIFIED"} commit={m.evidenceCommit} evidence={m.evidenceUrl} note={m.evidenceNote} />
                    ) : (
                      <p className="text-xs text-muted">Start the tasks first; verification opens once work is in progress.</p>
                    )}
                  </div>
                  {m.questions.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-xs text-faint">{m.questions.length} interview questions you&apos;ll get on this</summary>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                        {m.questions.map((q) => (
                          <li key={q.id}>{q.question}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
