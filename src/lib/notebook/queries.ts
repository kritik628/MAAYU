import type { PrismaClient } from "@prisma/client";
import { istMidnight, istYmd } from "@/lib/planner/service";
import { CS_TOPICS, OTHER_TOPICS, parseQuery, planTopics, reviseOrder, scoreNote, snippet } from "./core";

export const parseTags = (json: string): string[] => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** Topic choices: A2Z steps in sheet order, then CS subjects, then the rest. */
export async function allTopics(db: PrismaClient): Promise<string[]> {
  const steps = await db.sheetStep.findMany({ where: { sheet: "A2Z" }, orderBy: { order: "asc" }, select: { title: true } });
  return [...steps.map((s) => s.title), ...Object.values(CS_TOPICS), ...OTHER_TOPICS];
}

export type NoteListItem = Awaited<ReturnType<typeof listNotes>>[number];

/** All notes (single user: a few hundred at most), filtered and ranked in memory so it works the same on SQLite and Postgres. */
export async function listNotes(db: PrismaClient, opts: { q?: string; topic?: string } = {}) {
  const notes = await db.note.findMany({
    where: opts.topic ? { topic: opts.topic } : undefined,
    orderBy: { updatedAt: "desc" },
    include: { problems: { select: { id: true, title: true } }, _count: { select: { images: true } } },
  });
  const q = parseQuery(opts.q ?? "");
  const searching = q.terms.length > 0 || q.tags.length > 0;
  const rows = notes
    .map((n) => {
      const tags = parseTags(n.tags);
      const score = scoreNote({ title: n.title, topic: n.topic, bodyMd: n.bodyMd, tags, problemTitles: n.problems.map((p) => p.title) }, q);
      return { ...n, tags, score, excerpt: snippet(n.bodyMd, q.terms) };
    })
    .filter((n) => n.score !== null);
  if (searching) rows.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return rows;
}

/**
 * Revise mode: notes for the topics in today's plan (and notes linked to today's problems),
 * least recently re-read first. With no plan today, notes not re-read for 14+ days.
 */
export async function notesForToday(db: PrismaClient, now = new Date()) {
  const plan = await db.dailyPlan.findUnique({
    where: { date: istMidnight(istYmd(now)) },
    include: { items: { include: { problem: { select: { id: true, step: { select: { title: true } } } } } } },
  });
  const items = (plan?.items ?? []).filter((i) => i.status !== "SKIPPED");
  const topics = planTopics(items.map((i) => ({ kind: i.kind, topic: i.topic, problemId: i.problemId, stepTitle: i.problem?.step?.title ?? null })));
  const problemIds = items.map((i) => i.problemId).filter((x): x is number => x != null);

  const include = { problems: { select: { id: true, title: true } }, _count: { select: { images: true } } } as const;
  if (plan) {
    const notes = await db.note.findMany({
      where: { OR: [{ topic: { in: topics } }, { problems: { some: { id: { in: problemIds } } } }] },
      include,
    });
    return { hasPlan: true, topics, notes: reviseOrder(notes, now.getTime()) };
  }
  const stale = await db.note.findMany({
    where: { OR: [{ lastReviewedAt: null }, { lastReviewedAt: { lt: new Date(now.getTime() - 14 * 86400000) } }] },
    include,
  });
  return { hasPlan: false, topics: [] as string[], notes: reviseOrder(stale, now.getTime()).slice(0, 8) };
}
