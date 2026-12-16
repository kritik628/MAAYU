import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { OA_FORMATS, type OaSection } from "@/lib/tests/service";
import { OaRunner } from "./runner";

export const metadata = { title: "OA simulation · Senior" };

export default function OaPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const sim = Number.isInteger(Number(id)) ? await db.oaSim.findUnique({ where: { id: Number(id) } }) : null;
  if (!sim) notFound();
  const ids: number[] = JSON.parse(sim.problemIds);
  const ps = await db.problem.findMany({ where: { id: { in: ids } } });
  const finished = !!sim.finishedAt;
  const sections: OaSection[] = JSON.parse(sim.sectionsJson);
  const f = OA_FORMATS[sim.kind as keyof typeof OA_FORMATS];
  return (
    <OaRunner
      sim={{ id: sim.id, kind: sim.kind, label: f?.label ?? sim.kind, minutes: sim.minutes, dsaMinutes: f?.dsaMinutes ?? 60, startedAt: sim.startedAt.toISOString(), score: sim.score }}
      problems={ids
        .map((i) => ps.find((p) => p.id === i))
        .filter((p) => !!p)
        .map((p) => ({ id: p.id, title: p.title, difficulty: p.lcDifficulty ?? p.difficulty, url: p.leetcodeUrl ?? p.tufUrl ?? "#" }))}
      // Answer keys go to the browser only once the sim is submitted.
      sections={sections.map((s) => ({ ...s, items: s.items.map((it) => ({ id: it.id, q: it.q, options: it.options, answer: finished ? it.answer : null, why: finished ? it.why : null })) }))}
      done={finished ? { results: JSON.parse(sim.resultsJson ?? "{}"), answers: JSON.parse(sim.answersJson ?? "{}") } : null}
    />
  );
}
