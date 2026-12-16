import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { StepTestRunner } from "./runner";

export const metadata = { title: "Step test · Senior" };

export default function TestPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const t = await db.stepTest.findUnique({ where: { id: Number(id) }, include: { step: true } });
  if (!t) notFound();
  const ids: number[] = JSON.parse(t.problemIds);
  const problems = await db.problem.findMany({ where: { id: { in: ids } } });
  const ordered = ids.map((i) => problems.find((p) => p.id === i)!).filter(Boolean);
  return (
    <StepTestRunner
      test={{
        id: t.id,
        step: t.step?.title ?? "Mixed revision test",
        minutes: t.minutes,
        startedAt: t.startedAt.toISOString(),
        finished: !!t.finishedAt,
        score: t.score,
        results: t.resultsJson ? JSON.parse(t.resultsJson) : null,
      }}
      problems={ordered.map((p) => ({ id: p.id, title: p.title, difficulty: p.lcDifficulty ?? p.difficulty, url: p.leetcodeUrl ?? p.tufUrl ?? "#" }))}
    />
  );
}
