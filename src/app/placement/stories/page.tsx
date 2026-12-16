import { Suspense } from "react";
import { connection } from "next/server";
import { db, parseJsonArray } from "@/lib/db";
import { lpCoverage } from "@/lib/mocks/core";
import { StartMockButton } from "../../mocks/ui";
import { StoryCard, StoryForm } from "../ui";

export default function StoriesPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  const rows = await db.starStory.findMany({ orderBy: { createdAt: "asc" } });
  const stories = rows.map((s) => ({ id: s.id, title: s.title, situation: s.situation, task: s.task, action: s.action, result: s.result, principles: parseJsonArray(s.principles) }));
  const coverage = lpCoverage(stories.map((s) => ({ principles: s.principles, complete: !!(s.situation && s.task && s.action && s.result) })));
  const covered = coverage.filter((c) => c.stories > 0).length;

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-2 flex flex-wrap items-baseline gap-3">
          <h2 className="flex-1 font-medium">Leadership Principle coverage: {covered}/{coverage.length} core principles</h2>
          <StartMockButton kind="BEHAVIORAL" label="Practise in a mock" />
        </div>
        <p className="mb-3 text-xs text-muted">Amazon asks 2–3 LP questions in every round. Aim for two complete stories per principle below; one story can cover several. Projects, college fests, team assignments and internships all count.</p>
        <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {coverage.map((c) => (
            <li key={c.key} className="flex items-center gap-2">
              <span className="flex-1">{c.name}</span>
              <span className={`font-mono text-xs ${c.stories >= 2 ? "text-accent" : c.stories === 1 ? "text-warn" : "text-bad"}`}>{c.stories}</span>
            </li>
          ))}
        </ul>
      </section>

      {stories.map((s) => (
        <section key={s.id} className="rounded-xl border border-line bg-surface p-4">
          <StoryCard s={s} />
        </section>
      ))}

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-medium">Add a story</h2>
        <StoryForm />
      </section>
    </div>
  );
}
