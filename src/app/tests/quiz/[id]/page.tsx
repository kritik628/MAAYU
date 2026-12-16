import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { quizForAttempt, type GradedItem } from "@/lib/tests/service";
import { QUIZ_SUBJECTS } from "@/lib/tests/cs";
import { aiEnabled } from "@/lib/ai/senior";
import { QuizRunner, type QItem } from "./runner";

export const metadata = { title: "Quiz · Senior" };

export default function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const q = Number.isInteger(Number(id)) ? await quizForAttempt(db, Number(id)) : null;
  if (!q) notFound();
  const finished = !!q.attempt.finishedAt;
  const ai = aiEnabled();
  const items: QItem[] = q.items.map((it) => ({
    id: it.id,
    kind: it.kind as QItem["kind"],
    subject: QUIZ_SUBJECTS[it.subject] ?? it.subject,
    question: it.question,
    options: it.optionsJson ? JSON.parse(it.optionsJson) : null,
    inReview: !!it.nextReviewAt && !finished,
    // Model answers reach the page only after submitting, or for self-grading when AI is off.
    modelAnswer: it.kind === "SHORT" && (finished || !ai) ? it.answer : null,
  }));
  return (
    <QuizRunner
      attemptId={q.attempt.id}
      title={q.attempt.subject === "REVIEW" ? "Quiz review" : `${QUIZ_SUBJECTS[q.attempt.subject] ?? q.attempt.subject} quiz`}
      items={items}
      aiGrades={ai}
      startedAt={q.attempt.startedAt.toISOString()}
      done={finished ? { score: q.attempt.score ?? 0, graded: JSON.parse(q.attempt.gradingJson ?? "[]") as GradedItem[], answers: JSON.parse(q.attempt.answersJson ?? "{}") } : null}
    />
  );
}
