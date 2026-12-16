"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { aiEnabled, AI_OFF_HINT, AiUnavailableError } from "@/lib/ai/senior";
import { createMock, finishMock, logHumanMock } from "@/lib/mocks/service";
import { MOCK_KINDS, type MockKind } from "@/lib/mocks/core";

const kindSchema = z.enum(Object.keys(MOCK_KINDS) as [MockKind, ...MockKind[]]);
const touch = () => ["/mocks", "/", "/progress", "/tests", "/placement"].forEach((p) => revalidatePath(p));

export async function startMock(kind: string, companyId: number | null): Promise<{ error: string }> {
  if (!aiEnabled()) return { error: `AI mocks need a key. ${AI_OFF_HINT}. You can still log a mock with a real person below.` };
  const active = await db.mockInterview.findFirst({ where: { status: "ACTIVE" }, select: { id: true } });
  if (active) redirect(`/mocks/${active.id}`);
  const id = await createMock(db, kindSchema.parse(kind), companyId);
  redirect(`/mocks/${id}`);
}

export async function endMock(id: number): Promise<{ error?: string; abandoned?: boolean }> {
  try {
    const r = await finishMock(db, id);
    touch();
    if ("error" in r) return { error: r.error };
    return { abandoned: "abandoned" in r };
  } catch (e) {
    return { error: e instanceof AiUnavailableError ? e.message : `Scoring failed: ${(e as Error).message}. Try again; the transcript is saved.` };
  }
}

export async function abandonMock(id: number) {
  await db.mockInterview.update({ where: { id }, data: { status: "ABANDONED", finishedAt: new Date() } });
  touch();
  redirect("/mocks");
}

const score = z.coerce.number().int().min(1).max(5).nullable().catch(null);
const human = z.object({
  kind: kindSchema,
  interviewer: z.string().trim().max(100),
  companyId: z.coerce.number().int().positive().nullable().catch(null),
  problemSolving: score,
  communication: score,
  codeQuality: score,
  csDepth: score,
  notes: z.string().trim().max(4000),
  followUp: z.string().trim().max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function saveHumanMock(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const get = (k: string) => (form.get(k) as string | null) ?? "";
  const p = human.safeParse({
    kind: get("kind"),
    interviewer: get("interviewer"),
    companyId: get("companyId") || null,
    problemSolving: get("problemSolving") || null,
    communication: get("communication") || null,
    codeQuality: get("codeQuality") || null,
    csDepth: get("csDepth") || null,
    notes: get("notes"),
    followUp: get("followUp"),
    date: get("date"),
  });
  if (!p.success) return { error: "Check the form: round, date and at least one score." };
  const v = p.data;
  const scores = { problemSolving: v.problemSolving, communication: v.communication, codeQuality: v.codeQuality, csDepth: v.csDepth };
  if (Object.values(scores).every((x) => x == null)) return { error: "Give at least one score (1–5)." };
  await logHumanMock(db, { kind: v.kind, interviewer: v.interviewer, companyId: v.companyId, scores, notes: v.notes, followUp: v.followUp, at: new Date(`${v.date}T18:00:00+05:30`) });
  touch();
  return { ok: true };
}

export async function setFollowUpDone(id: number, done: boolean) {
  await db.followUp.update({ where: { id }, data: { status: done ? "DONE" : "OPEN", doneAt: done ? new Date() : null } });
  touch();
}

export async function deleteMock(id: number) {
  await db.mockInterview.delete({ where: { id } });
  touch();
  redirect("/mocks");
}
