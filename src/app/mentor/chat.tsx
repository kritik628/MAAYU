"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Markdown } from "@/components/Markdown";
import { deleteThread, proposeResource } from "./actions";

type Citation = { url: string; title: string | null };
export type Msg = { id: number | string; role: "USER" | "ASSISTANT"; text: string; citations: Citation[]; model?: string | null };

const STARTERS = [
  "Kya main Amazon ke liye on track hun? Numbers ke saath batao.",
  "Is hafte mera sabse bada problem kya hai, aur kya change karu?",
  "BarberBook mein next kya banau?",
  "Amazon SDE intern/FTE OA ka latest pattern kya hai? (search karke batao)",
];

export function Chat({ threadId, initial, aiOn, prefill }: { threadId: number | null; initial: Msg[]; aiOn: boolean; prefill?: string }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [input, setInput] = useState(prefill ?? "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tid, setTid] = useState(threadId);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, busy]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setBusy(true);
    setStatus("thinking…");
    setInput("");
    const draftId = `a${Date.now()}`;
    setMsgs((m) => [...m, { id: `u${Date.now()}`, role: "USER", text: message, citations: [] }, { id: draftId, role: "ASSISTANT", text: "", citations: [] }]);
    const patchDraft = (f: (m: Msg) => Msg) => setMsgs((ms) => ms.map((m) => (m.id === draftId ? f(m) : m)));
    let newThread: number | null = null;
    try {
      const res = await fetch("/api/mentor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ threadId: tid, message }) });
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Request failed (${res.status})`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { t: string; d?: string; id?: number; citations?: Citation[]; model?: string; resetThread?: boolean };
          if (ev.t === "thread" && ev.id && !tid) newThread = ev.id;
          if (ev.t === "status") setStatus(ev.d ?? null);
          if (ev.t === "text") {
            setStatus(null);
            patchDraft((m) => ({ ...m, text: m.text + (ev.d ?? "") }));
          }
          if (ev.t === "done") patchDraft((m) => ({ ...m, id: ev.id ?? m.id, citations: ev.citations ?? [], model: ev.model }));
          if (ev.t === "error") {
            if (ev.resetThread) newThread = null;
            throw new Error(ev.d);
          }
        }
      }
      if (newThread) {
        setTid(newThread);
        router.replace(`/mentor?t=${newThread}`, { scroll: false });
      }
      router.refresh();
    } catch (e) {
      // Failed turn: drop it from view and give the text back for a retry.
      setMsgs((ms) => ms.slice(0, -2));
      setInput(message);
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <div className="flex min-h-[60vh] flex-col">
      <div className="flex-1 space-y-5">
        {msgs.length === 0 && (
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4 text-sm">
            <p className="text-muted">
              Maayu sees your real data (progress, roadmap, last 7 days, BarberBook, tests, notebook) and searches the web for anything current. Ask in Hinglish. For problems you get hints
              first, not the solution.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" disabled={!aiOn || busy} onClick={() => send(s)} className="rounded-lg border border-line px-3 py-1.5 text-left text-muted hover:border-muted hover:text-ink">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) => (m.role === "USER" ? <UserBubble key={m.id} text={m.text} /> : <SeniorMsg key={m.id} m={m} />))}
        {status && <p className="animate-pulse text-xs text-faint">Maayu is {status}</p>}
        <div ref={endRef} />
      </div>

      <form
        className="sticky bottom-0 -mx-4 mt-6 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {error && <p className="mb-2 text-sm text-bad">{error}</p>}
        {!aiOn && <p className="mb-2 text-sm text-warn">Maayu is offline: <Link href="/connect" className="underline">connect Gemini</Link> to start chatting.</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={Math.min(6, Math.max(1, input.split("\n").length))}
            placeholder="Puchho… (Enter sends, Shift+Enter for a new line)"
            className="field flex-1 resize-none"
            maxLength={4000}
            disabled={!aiOn}
          />
          <button className="btn btn-accent" disabled={!aiOn || busy || !input.trim()}>
            {busy ? "…" : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 whitespace-pre-wrap">{text}</div>
    </div>
  );
}

function SeniorMsg({ m }: { m: Msg }) {
  if (!m.text) return null;
  return (
    <div className="space-y-2">
      <div className="text-xs text-faint">Maayu{m.model ? ` · ${m.model}` : ""}</div>
      <Markdown>{m.text}</Markdown>
      {m.citations.length > 0 && (
        <div className="space-y-1">
          <div className="text-xs text-faint">Sources</div>
          <ul className="space-y-1 text-sm">
            {m.citations.slice(0, 8).map((c) => (
              <Source key={c.url} c={c} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Source({ c }: { c: Citation }) {
  const [state, setState] = useState<"idle" | "done">("idle");
  const [, start] = useTransition();
  let host = c.url;
  try {
    host = new URL(c.url).hostname.replace(/^www\./, "");
  } catch {}
  return (
    <li className="flex flex-wrap items-baseline gap-x-2">
      <a href={c.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
        {c.title || host}
      </a>
      <span className="text-xs text-faint">{host}</span>
      <button
        type="button"
        disabled={state === "done"}
        className="text-xs text-muted hover:text-ink"
        title="Adds it to Resources as pending; you approve it there"
        onClick={() => start(async () => (await proposeResource(c.url, c.title, "OTHER"), setState("done")))}
      >
        {state === "done" ? (
          <>
            suggested ·{" "}
            <Link href="/resources" className="underline">
              review
            </Link>
          </>
        ) : (
          "+ suggest for Resources"
        )}
      </button>
    </li>
  );
}

export function DeleteThread({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      className="text-xs text-faint hover:text-bad"
      onClick={() => confirm("Delete this chat permanently?") && start(async () => (await deleteThread(id), router.push("/mentor")))}
    >
      delete chat
    </button>
  );
}
