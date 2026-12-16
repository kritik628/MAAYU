"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Markdown } from "@/components/Markdown";
import { readNdjson } from "@/lib/ndjson";
import { mmss, useTicker } from "../../revise/ui";
import { abandonMock, endMock } from "../actions";

type Msg = { id: number | string; role: "USER" | "ASSISTANT"; text: string };
type Ev = { t: string; d?: string; id?: number; ended?: boolean };

export function InterviewRoom({ mock, initial }: { mock: { id: number; label: string; minutes: number; startedAt: string; company: string | null }; initial: Msg[] }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [scoring, startScoring] = useTransition();
  const kicked = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const tick = useTicker(true);
  const [offset] = useState(() => Math.max(0, Math.floor((Date.now() - new Date(mock.startedAt).getTime()) / 1000)));
  const elapsed = offset + tick;
  const left = mock.minutes * 60 - elapsed;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, busy]);

  const turn = async (message: string | null) => {
    setBusy(true);
    setErr(null);
    setStatus("…");
    const draftId = `a${Date.now()}`;
    setMsgs((m) => [...m, ...(message ? [{ id: `u${Date.now()}`, role: "USER" as const, text: message }] : []), { id: draftId, role: "ASSISTANT", text: "" }]);
    try {
      const res = await fetch(`/api/mocks/${mock.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Request failed (${res.status})`);
      await readNdjson<Ev>(res, (ev) => {
        if (ev.t === "status") setStatus(ev.d ?? null);
        if (ev.t === "text") {
          setStatus(null);
          setMsgs((ms) => ms.map((m) => (m.id === draftId ? { ...m, text: m.text + (ev.d ?? "") } : m)));
        }
        if (ev.t === "done" && ev.ended) setEnded(true);
        if (ev.t === "error") throw new Error(ev.d);
      });
    } catch (e) {
      setMsgs((ms) => ms.filter((m) => m.id !== draftId).slice(0, message ? -1 : undefined));
      if (message) setInput(message);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  useEffect(() => {
    if (initial.length === 0 && !kicked.current) {
      kicked.current = true;
      void turn(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = () => {
    const m = input.trim();
    if (!m || busy) return;
    setInput("");
    void turn(m);
  };

  const finish = () => {
    if (!ended && elapsed < mock.minutes * 30 && !confirm("End the interview early? It'll be scored on what's there.")) return;
    startScoring(async () => {
      const r = await endMock(mock.id);
      if (r.error) setErr(r.error);
      else router.refresh();
    });
  };

  return (
    <div className="flex min-h-[70vh] flex-col">
      <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
        <Link href="/mocks" className="text-xs text-faint hover:underline">Mocks</Link>
        <h1 className="font-serif text-xl">{mock.label}{mock.company ? ` · ${mock.company}` : ""}</h1>
        <span className="flex-1" />
        <span suppressHydrationWarning className={`font-mono tabular-nums ${left < 0 ? "text-bad" : left < 300 ? "text-warn" : "text-muted"}`}>{left < 0 ? `+${mmss(-left)}` : mmss(left)}</span>
        <button type="button" className="btn btn-accent text-sm" disabled={scoring || busy} onClick={finish}>
          {scoring ? "Scoring… (up to a minute)" : "End & get scorecard"}
        </button>
      </header>

      <div className="flex-1 space-y-5 py-4">
        {msgs.map((m) =>
          m.role === "USER" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[90%] rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5">
                <Markdown>{m.text}</Markdown>
              </div>
            </div>
          ) : m.text ? (
            <div key={m.id} className="space-y-1">
              <div className="text-xs text-faint">Interviewer</div>
              <Markdown>{m.text}</Markdown>
            </div>
          ) : null,
        )}
        {status && <p className="animate-pulse text-xs text-faint">Interviewer is typing {status}</p>}
        {ended && <p className="text-sm text-accent">The interview is over. Click “End &amp; get scorecard”.</p>}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur">
        {err && <p className="mb-2 text-sm text-bad">{err}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
              if (e.key === "Tab") {
                e.preventDefault();
                const t = e.currentTarget;
                const s = t.selectionStart;
                setInput(input.slice(0, s) + "    " + input.slice(t.selectionEnd));
                requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
              }
            }}
            rows={Math.min(14, Math.max(2, input.split("\n").length))}
            placeholder={'Think out loud. Code goes in a ``` block. Enter sends, Shift+Enter for a new line.'}
            className={`field flex-1 resize-none ${input.includes("```") ? "font-mono text-sm" : ""}`}
            disabled={ended}
            maxLength={8000}
          />
          <button type="button" className="btn" disabled={busy || !input.trim() || ended} onClick={send}>
            Send
          </button>
        </div>
        <div className="mt-1 flex gap-3 text-xs text-faint">
          <span>No editorials, no AI help: treat it like the real thing.</span>
          <span className="flex-1" />
          <button type="button" className="hover:text-bad" onClick={() => confirm("Abandon this mock? It won't be scored.") && abandonMock(mock.id)}>
            abandon
          </button>
        </div>
      </div>
    </div>
  );
}
