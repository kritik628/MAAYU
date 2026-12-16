"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { buildQuiz, createMixedTest, createOaSim, finishOaSim, gradeQuiz } from "@/lib/tests/service";
import { AiUnavailableError } from "@/lib/ai/senior";

const touch = () => {
  for (const p of ["/tests", "/progress", "/revise", "/", "/dsa"]) revalidatePath(p);
};

export async function startQuiz(subject: string): Promise<{ error: string }> {
  let r;
  try {
    r = await buildQuiz(db, z.string().max(20).parse(subject));
  } catch (e) {
    return { error: e instanceof AiUnavailableError ? e.message : `Couldn't build the quiz: ${(e as Error).message}` };
  }
  if ("error" in r) return r;
  redirect(`/tests/quiz/${r.attemptId}`);
}

const result = z.enum(["RIGHT", "PARTIAL", "WRONG"]);
export async function submitQuiz(attemptId: number, answers: Record<string, string>, selfGrades: Record<string, z.infer<typeof result>>) {
  const a = z.record(z.string(), z.string().max(4000)).parse(answers);
  const s = z.record(z.string(), result).parse(selfGrades);
  try {
    const r = await gradeQuiz(db, attemptId, a, s);
    touch();
    return r;
  } catch (e) {
    return { error: `Grading failed: ${(e as Error).message}. Your answers weren't saved as graded; try again.` };
  }
}

export async function startMixed(): Promise<{ error: string }> {
  const r = await createMixedTest(db);
  if ("error" in r) return { error: r.error! };
  redirect(`/revise/test/${r.id}`);
}

export async function startOa(kind: "AMAZON" | "FINTECH"): Promise<{ error: string }> {
  const r = await createOaSim(db, z.enum(["AMAZON", "FINTECH"]).parse(kind));
  if ("error" in r) return { error: r.error! };
  redirect(`/tests/oa/${r.id}`);
}

const oaProblems = z.array(z.object({ problemId: z.number().int(), result: z.enum(["SOLVED", "PARTIAL", "NOT"]), minutes: z.number().int().min(0).max(600).nullable() }));
export async function submitOa(id: number, problems: z.input<typeof oaProblems>, answers: Record<string, string>) {
  const r = await finishOaSim(db, id, oaProblems.parse(problems), z.record(z.string(), z.string().max(10)).parse(answers));
  touch();
  return r;
}
