import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { HR_QUESTIONS } from "@/lib/mocks/core";
import { StartMockButton } from "../../mocks/ui";
import { HrItem } from "../ui";

export default function HrPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  const answers = new Map((await db.hrAnswer.findMany()).map((a) => [a.key, a.answer]));
  const prepared = HR_QUESTIONS.filter((h) => answers.get(h.key)?.trim()).length;
  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-baseline gap-3 rounded-xl border border-line bg-surface p-4">
        <p className="flex-1 text-sm text-muted">
          {prepared}/{HR_QUESTIONS.length} prepared. Write rough answers, then say them out loud; don&apos;t memorise word for word.
        </p>
        <StartMockButton kind="HR" label="Practise in an HR mock" />
      </section>
      <ul className="space-y-5 rounded-xl border border-line bg-surface p-4">
        {HR_QUESTIONS.map((h) => (
          <HrItem key={h.key} k={h.key} q={h.q} tip={h.tip} answer={answers.get(h.key) ?? ""} />
        ))}
      </ul>
    </div>
  );
}
