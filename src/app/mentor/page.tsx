import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { aiEnabled, aiModel } from "@/lib/ai/senior";
import { Chat, DeleteThread, type Msg } from "./chat";

export const metadata = { title: "Senior · Mentor" };
type SP = Promise<{ t?: string; q?: string }>;

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d);

export default function MentorPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const tid = Number(sp.t);
  const [threads, thread] = await Promise.all([
    db.chatThread.findMany({ orderBy: { updatedAt: "desc" }, take: 30, select: { id: true, title: true, updatedAt: true } }),
    Number.isInteger(tid) && tid > 0 ? db.chatThread.findUnique({ where: { id: tid }, include: { messages: { orderBy: { id: "asc" } } } }) : null,
  ]);
  const msgs: Msg[] = (thread?.messages ?? []).map((m) => ({
    id: m.id,
    role: m.role as Msg["role"],
    text: m.text,
    citations: m.citationsJson ? JSON.parse(m.citationsJson) : [],
    model: m.model,
  }));
  const on = aiEnabled();

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="font-serif text-2xl">Senior</h1>
        <span className="text-xs text-faint">{on ? aiModel() : "offline"} · web search on</span>
        <span className="flex-1" />
        {thread && <DeleteThread id={thread.id} />}
        <Link href="/mentor" className="btn text-sm">
          New chat
        </Link>
      </header>
      {threads.length > 0 && (
        <details className="text-sm" open={!thread && threads.length > 0}>
          <summary className="cursor-pointer text-xs text-faint">Past chats ({threads.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/mentor?t=${t.id}`} className={`flex gap-3 px-3 py-2 hover:bg-surface-2 ${t.id === thread?.id ? "text-ink" : "text-muted"}`}>
                  <span className="flex-1 truncate">{t.title}</span>
                  <span className="text-xs text-faint">{fmt(t.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Chat key={thread?.id ?? "new"} threadId={thread?.id ?? null} initial={msgs} aiOn={on} prefill={sp.q?.slice(0, 1000)} />
    </div>
  );
}
