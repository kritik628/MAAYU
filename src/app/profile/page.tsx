import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db, parseJsonArray } from "@/lib/db";
import { ProfileForm, Targets, type TargetView } from "./forms";
import { daysUntil } from "@/lib/time";
import { authEnabled } from "@/lib/auth";
import { logout } from "../login/actions";

export const metadata = { title: "Profile · Senior" };

const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);

export default function ProfilePage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-2xl">Profile</h1>
        <p className="text-sm text-muted">What the planner and mentor know about you. Edit it as things change.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Content />
      </Suspense>
      <Suspense>
        <SignOut />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  const [p, targets, project] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 } }),
    db.targetCompany.findMany({ orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] }),
    db.project.findFirst({ include: { milestones: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { questions: true } } } } } }),
  ]);
  if (!p) return <p className="text-muted">No profile yet. Run <code className="font-mono">npm run db:seed</code>.</p>;

  const tv: TargetView[] = targets.map((t) => ({
    id: t.id,
    name: t.name,
    tier: t.tier,
    avgCtcLpa: t.avgCtcLpa,
    cgpaCutoff: t.cgpaCutoff,
    status: t.status,
    isPrimary: t.isPrimary,
  }));

  return (
    <>
      <ProfileForm
        daysLeft={daysUntil(p.placementSeasonStart)}
        p={{
          name: p.name,
          college: p.college,
          degree: p.degree,
          gradYear: p.gradYear,
          cgpa: p.cgpa,
          placementSeasonStart: day(p.placementSeasonStart),
          primaryGoal: p.primaryGoal,
          language: p.language,
          dsaLevel: p.dsaLevel,
          leetcodeHandle: p.leetcodeHandle,
          codeforcesHandle: p.codeforcesHandle,
          strengths: parseJsonArray(p.strengths).join(", "),
          weakTopics: parseJsonArray(p.weakTopics).join(", "),
          biggestProblem: p.biggestProblem,
          notes: p.notes,
          dailyHoursDefault: p.dailyHoursDefault,
        }}
      />

      <Targets rows={tv} />

      {project && (
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-medium">{project.name} — resume claims</h2>
            {project.repoUrl && (
              <a href={project.repoUrl} target="_blank" rel="noreferrer" className="text-sm text-muted hover:underline">
                repo
              </a>
            )}
          </div>
          <p className="text-sm text-muted">
            Every claim must reach “verified” (commit + evidence) before placement season. Tasks, evidence and interview questions live on the{" "}
            <Link href="/barberbook" className="text-ink underline">
              BarberBook tracker
            </Link>
            .
          </p>
          <ul className="mt-3 divide-y divide-line">
            {project.milestones.map((m) => (
              <li key={m.id} className="flex items-baseline gap-3 py-2 text-sm">
                <span className={`w-24 shrink-0 text-xs ${m.status === "VERIFIED" ? "text-accent" : m.status === "NOT_STARTED" ? "text-faint" : "text-warn"}`}>
                  {m.status.replace("_", " ").toLowerCase()}
                </span>
                <span className="flex-1">{m.title}</span>
                <span className="text-xs text-faint">{m._count.questions} Qs</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Only on a deployed copy with APP_PASSWORD set. */
async function SignOut() {
  await connection();
  if (!authEnabled()) return null;
  return (
    <form action={logout} className="border-t border-line pt-4">
      <button className="btn">Sign out on this device</button>
    </form>
  );
}
