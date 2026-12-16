"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { submitQuiz } from "../../actions";
import type { GradedItem } from "@/lib/tests/service";

export type QItem = { id: number; kind: "MCQ" | "SHORT"; subject: string; question: string; options: string[] | null; inReview: boolean; modelAnswer: string | null };
type Grade = "RIGHT" | "PARTIAL" | "WRONG";
type Done = { score: number; graded: GradedItem[]; answers: Record<string, string> };

const TONE: Record<Grade, string> = { RIGHT: "text-accent", PARTIAL: "text-warn", WRONG: "text-bad" };
const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));

export function QuizRunner({ attemptId, title, items, aiGrades, done: initial }: { attemptId: number; title: string; items: QItem[]; aiGrades: boolean; startedAt: string; done: Done | null }) {
  const [answers, setAnswers] = useState<Record<string, string>>(initial?.answers ?? {});
  const [self, setSelf] = useState<Record<string, Grade>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<Done | null>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const graded = (id: number) => done?.graded.find((g) => g.itemId === id);
  const needSelf = !aiGrades && items.filter((i) => i.kind === "SHORT" && (answers[i.id] ?? "").trim() && !self[i.id]);
  const unanswered = items.filter((i) => !(answers[i.id] ?? "").trim()).length;

  const submit = () =>
    start(async () => {
      setErr(null);
      const r = await submitQuiz(attemptId, answers, self);
      if ("error" in r && r.error) setErr(r.error);
      else if ("graded" in r && r.graded) setDone({ score: r.score!, graded: r.graded, answers });
    });

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs text-faint">
          <Link href="/tests" className="hover:underline">Tests</Link> · {items.length} questions
        </p>
        <h1 className="font-serif text-2xl">{title}</h1>
        {done && (
          <p className="mt-1">
            <span className="font-serif text-xl">{Math.round(done.score * 100)}%</span>
            <span className="ml-2 text-sm text-muted">
              {done.graded.filter((g) => g.result !== "RIGHT").length
                ? `${done.graded.filter((g) => g.result !== "RIGHT").length} to review: they come back on the dates shown.`
                : "Clean sweep."}
            </span>
          </p>
        )}
      </header>

      <ol className="space-y-4">
        {items.map((it, n) => {
          const g = graded(it.id);
          return (
            <li key={it.id} className="space-y-2 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-2 text-xs text-faint">
                <span className="font-mono">{n + 1}</span>
                <span>{it.kind === "MCQ" ? "MCQ" : "Short answer"}</span>
                {it.inReview && <span className="text-warn">review</span>}
                {g && <span className={`ml-auto font-medium ${TONE[g.result]}`}>{g.result.toLowerCase()}</span>}
              </div>
              <p className="whitespace-pre-wrap">{it.question}</p>
              {it.kind === "MCQ" && it.options ? (
                <div className="space-y-1">
                  {it.options.map((o, i) => {
                    const chosen = answers[it.id] === String(i);
                    const right = g && o === g.correct;
                    return (
                      <label key={i} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${done ? "cursor-default" : "hover:bg-surface-2"} ${right ? "bg-surface-2 text-accent" : chosen && g ? "text-bad" : ""}`}>
                        <input type="radio" className="mt-1" name={`q${it.id}`} disabled={!!done} checked={chosen} onChange={() => setAnswers((a) => ({ ...a, [it.id]: String(i) }))} />
                        <span>{o}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <>
                  <textarea
                    className="field w-full"
                    rows={3}
                    maxLength={4000}
                    disabled={!!done}
                    placeholder="2–4 sentences, like you'd say it in the interview"
                    value={answers[it.id] ?? ""}
                    onChange={(e) => setAnswers((a) => ({ ...a, [it.id]: e.target.value }))}
                  />
                  {!done && !aiGrades && (answers[it.id] ?? "").trim() && (
                    <div className="space-y-2 text-sm">
                      {!revealed[it.id] ? (
                        <button type="button" className="text-xs text-accent hover:underline" onClick={() => setRevealed((r) => ({ ...r, [it.id]: true }))}>
                          Show model answer and grade yourself
                        </button>
                      ) : (
                        <>
                          <p className="rounded-lg bg-surface-2 p-2 text-muted">{it.modelAnswer}</p>
                          <div className="flex gap-2">
                            {(["RIGHT", "PARTIAL", "WRONG"] as Grade[]).map((x) => (
                              <button key={x} type="button" className={`btn text-xs ${self[it.id] === x ? "btn-accent" : ""}`} onClick={() => setSelf((s) => ({ ...s, [it.id]: x }))}>
                                {x === "RIGHT" ? "Got it" : x === "PARTIAL" ? "Partly" : "Missed it"}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
              {g && (
                <div className="space-y-1 border-t border-line pt-2 text-sm">
                  {g.feedback && <p>{g.feedback}</p>}
                  {it.kind === "SHORT" && <p className="text-muted">Reference: {g.correct}</p>}
                  {g.explanation && g.explanation !== g.correct && <p className="text-muted">{g.explanation}</p>}
                  {g.nextReviewAt && <p className="text-xs text-faint">Back for review on {fmt(g.nextReviewAt)}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {!done ? (
        <div className="space-y-2">
          {err && <p className="text-sm text-bad">{err}</p>}
          {needSelf && needSelf.length > 0 && <p className="text-xs text-warn">Grade your {needSelf.length} short answer{needSelf.length === 1 ? "" : "s"} first (AI is off).</p>}
          <button className="btn btn-accent" disabled={pending || (needSelf && needSelf.length > 0)} onClick={submit}>
            {pending ? (aiGrades ? "Grading…" : "Saving…") : unanswered ? `Submit (${unanswered} unanswered count as wrong)` : "Submit"}
          </button>
        </div>
      ) : (
        <div className="flex gap-4 text-sm">
          <Link href="/tests" className="text-accent hover:underline">Back to tests</Link>
          <Link href={`/mentor?q=${encodeURIComponent(`Mera ${title} ka result: ${Math.round(done.score * 100)}%. Galat wale: ${done.graded.filter((g) => g.result !== "RIGHT").map((g) => items.find((i) => i.id === g.itemId)?.question).join(" | ")}. Inke concepts samjhao, short mein.`.slice(0, 1000))}`} className="text-muted hover:text-ink">
            Discuss mistakes with Senior →
          </Link>
        </div>
      )}
    </div>
  );
}
