import { Suspense } from "react";
import { connection } from "next/server";
import { aiProvider, geminiModel } from "@/lib/ai/senior";
import { ConnectForm } from "./form";

export const metadata = { title: "Connect AI · Maayu" };

export default function ConnectPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-serif text-3xl">Connect Gemini</h1>
        <p className="mt-2 text-muted">
          Maayu&apos;s brain: the mentor chat, mock interviews, contest and weekly reviews, and the honest analysis on Progress.
        </p>
      </header>
      <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <Suspense fallback={<p className="text-sm text-faint">Checking…</p>}>
          <Status />
        </Suspense>
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm sm:p-5">
        <h2 className="font-medium">Get a free key (2 minutes)</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
          <li>
            Open{" "}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-ink underline">
              aistudio.google.com/apikey
            </a>{" "}
            and sign in with your Google account.
          </li>
          <li>Click <b className="text-ink">Create API key</b> and copy it.</li>
          <li>Paste it above and press <b className="text-ink">Test & connect</b>.</li>
        </ol>
        <p className="mt-3 text-faint">
          The free tier is enough for one person. Your Gemini app subscription is separate and doesn&apos;t include API access.
          The key is saved only in <code>.env</code> on this laptop; Maayu never shows it again or sends it anywhere except Google.
        </p>
      </section>
    </div>
  );
}

async function Status() {
  await connection();
  const p = aiProvider();
  const key = process.env.GEMINI_API_KEY;
  return (
    <>
      {p === "claude" && <p className="mb-3 text-sm text-muted">Currently using Claude. Connecting Gemini switches Maayu to Gemini ({geminiModel()}).</p>}
      <ConnectForm connected={p === "gemini"} hint={key ? key.slice(-4) : null} />
    </>
  );
}
