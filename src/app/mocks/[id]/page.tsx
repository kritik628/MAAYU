import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Markdown } from "@/components/Markdown";
import { DIM_LABEL, MOCK_KINDS, type Dim, type MockKind } from "@/lib/mocks/core";
import type { MockSetup } from "@/lib/ai/mock";
import { InterviewRoom } from "./room";
import { DeleteMock } from "../ui";

export const metadata = { title: "Mock interview · Senior" };

const VERDICT: Record<string, { label: string; tone: string }> = {
  strong_hire: { label: "Strong hire", tone: "text-accent" },
  hire: { label: "Hire", tone: "text-accent" },
  lean_hire: { label: "Lean hire", tone: "text-warn" },
  lean_no_hire: { label: "Lean no hire", tone: "text-warn" },
  no_hire: { label: "No hire", tone: "text-bad" },
};

export default function MockPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

type Card = Record<Dim, number | null> & {
  verdict: string | null;
  summary: string;
  strengths: string[];
  fixes: string[];
  answerNotes: string;
  followUp: { title: string; detail: string; minutes: number } | null;
};

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  const m = Number.isInteger(id)
    ? await db.mockInterview.findUnique({ where: { id }, include: { messages: { orderBy: { id: "asc" } }, company: { select: { name: true } }, followUps: true } })
    : null;
  if (!m) notFound();
  const kind = m.kind as MockKind;
  const label = MOCK_KINDS[kind].label;

  if (m.status === "ACTIVE" && m.mode === "AI")
    return (
      <InterviewRoom
        mock={{ id: m.id, label, minutes: m.minutes, startedAt: m.startedAt.toISOString(), company: m.company?.name ?? null }}
        initial={m.messages.filter((x) => !x.hidden).map((x) => ({ id: x.id, role: x.role as "USER" | "ASSISTANT", text: x.text }))}
      />
    );

  const card = m.scorecardJson ? (JSON.parse(m.scorecardJson) as Card) : null;
  const { setup } = JSON.parse(m.setupJson) as { setup: Partial<MockSetup> };
  const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(m.startedAt);
  const visible = m.messages.filter((x) => !x.hidden);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs text-faint">
          <Link href="/mocks" className="hover:underline">Mocks</Link> · {when} · {m.mode === "HUMAN" ? `with ${m.interviewer ?? "a real person"}` : (m.model ?? "AI")}
        </p>
        <h1 className="font-serif text-2xl">
          {label}
          {m.company ? ` · ${m.company.name}` : ""}
        </h1>
        {setup.problem && (
          <p className="text-sm text-muted">
            Problem:{" "}
            {setup.problem.url ? (
              <a href={setup.problem.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{setup.problem.title}</a>
            ) : (
              setup.problem.title
            )}
          </p>
        )}
        {setup.lldPrompt && <p className="text-sm text-muted">Design: {setup.lldPrompt}</p>}
      </header>

      {m.status === "ABANDONED" && <p className="text-sm text-muted">Abandoned: not scored.</p>}

      {card && (
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline gap-3">
            {m.overall != null && <span className="font-serif text-3xl">{Math.round(m.overall * 100)}%</span>}
            {card.verdict && <span className={`font-medium ${VERDICT[card.verdict]?.tone ?? ""}`}>{VERDICT[card.verdict]?.label ?? card.verdict}</span>}
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(DIM_LABEL) as Dim[]).map((d) => (
              <div key={d} className="flex items-center gap-3 text-sm">
                <dt className="w-32 text-muted">{DIM_LABEL[d]}</dt>
                <dd className="flex flex-1 items-center gap-1" aria-label={card[d] == null ? "not tested" : `${card[d]} of 5`}>
                  {card[d] == null ? (
                    <span className="text-xs text-faint">not tested</span>
                  ) : (
                    <>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span key={i} className={`h-2 w-6 rounded-full ${i <= card[d]! ? (card[d]! >= 4 ? "bg-accent" : card[d]! === 3 ? "bg-warn" : "bg-bad") : "bg-surface-2"}`} />
                      ))}
                      <span className="ml-1 font-mono text-xs">{card[d]}/5</span>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {card.summary && <p className="whitespace-pre-wrap">{card.summary}</p>}
          {card.strengths.length > 0 && (
            <div className="text-sm">
              <div className="text-xs text-faint">Went well</div>
              <ul className="list-disc pl-5">{card.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          {card.fixes.length > 0 && (
            <div className="text-sm">
              <div className="text-xs text-faint">Fix next time</div>
              <ul className="list-disc pl-5">{card.fixes.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          {m.followUps.map((f) => (
            <p key={f.id} className="rounded-lg bg-surface-2 p-2 text-sm">
              <span className="text-xs text-faint">Follow-up task {f.status === "DONE" ? "(done)" : "(goes into your daily plan)"}: </span>
              {f.title}
              {f.detail && <span className="text-muted"> · {f.detail}</span>}
            </p>
          ))}
          {card.answerNotes && (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-faint">What a strong answer looked like</summary>
              <div className="mt-2">
                <Markdown>{card.answerNotes}</Markdown>
              </div>
            </details>
          )}
        </section>
      )}

      {visible.length > 0 && (
        <details open={!card}>
          <summary className="cursor-pointer text-xs text-faint">Transcript ({visible.length} messages)</summary>
          <div className="mt-3 space-y-4">
            {visible.map((x) => (
              <div key={x.id} className={x.role === "USER" ? "border-l-2 border-line pl-3" : ""}>
                <div className="text-xs text-faint">{x.role === "USER" ? "You" : "Interviewer"}</div>
                <Markdown>{x.text}</Markdown>
              </div>
            ))}
          </div>
        </details>
      )}
      <DeleteMock id={m.id} />
    </div>
  );
}
