"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { AiUnavailableError } from "@/lib/ai/senior";
import { researchCompany } from "@/lib/ai/placement";
import { aiReviewResume, recheckResume, saveResume } from "@/lib/placement/service";
import { STATUSES } from "@/lib/placement/core";
import { HR_QUESTIONS, LEADERSHIP_PRINCIPLES } from "@/lib/mocks/core";

const touch = (...extra: string[]) => ["/placement", "/", "/tests", "/mocks", "/profile", ...extra].forEach((p) => revalidatePath(p));
const errMsg = (e: unknown) => (e instanceof AiUnavailableError ? e.message : `Failed: ${(e as Error).message}`);

// ───────── companies ─────────

const dt = z
  .string()
  .trim()
  .transform((s) => (s ? new Date(`${s}+05:30`) : null))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), "Bad date");

const companySchema = z.object({
  status: z.enum(STATUSES),
  role: z.string().trim().max(100),
  cgpaCutoff: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().min(0).max(10).nullable()),
  eligibility: z.string().trim().max(500),
  oaAt: dt,
  interviewAt: dt,
  myNotes: z.string().trim().max(5000),
  processNotes: z.string().trim().max(20000),
});

export async function saveCompany(id: number, _: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const p = companySchema.safeParse(Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)])));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form" };
  const v = p.data;
  await db.targetCompany.update({
    where: { id },
    data: { ...v, role: v.role || null, eligibility: v.eligibility || null, myNotes: v.myNotes || null, processNotes: v.processNotes || null },
  });
  touch(`/placement/${id}`);
  return { ok: true };
}

export async function setCompanyStatus(id: number, status: string) {
  await db.targetCompany.update({ where: { id }, data: { status: z.enum(STATUSES).parse(status) } });
  touch();
}

export async function research(id: number): Promise<{ error?: string }> {
  const c = await db.targetCompany.findUnique({ where: { id } });
  if (!c) return { error: "Company not found" };
  try {
    const r = await researchCompany(c.name, c.role);
    await db.targetCompany.update({ where: { id }, data: { processNotes: r.notes, sourcesJson: JSON.stringify(r.sources), researchedAt: new Date() } });
    touch(`/placement/${id}`);
    return {};
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function toggleCheck(id: number, eventKey: string, item: string, done: boolean) {
  const c = await db.targetCompany.findUniqueOrThrow({ where: { id }, select: { checklistJson: true } });
  const all = JSON.parse(c.checklistJson ?? "{}") as Record<string, string[]>;
  const set = new Set(all[eventKey] ?? []);
  if (done) set.add(item);
  else set.delete(item);
  all[eventKey] = [...set];
  await db.targetCompany.update({ where: { id }, data: { checklistJson: JSON.stringify(all) } });
  revalidatePath(`/placement/${id}`);
}

// ───────── resume ─────────

export async function submitResume(_: unknown, form: FormData): Promise<{ error?: string }> {
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 50) return { error: "Paste the whole resume text (at least a few lines)." };
  if (text.length > 20000) return { error: "That's longer than any one-page resume. Paste only the resume." };
  await saveResume(db, text);
  touch("/placement/resume");
  redirect("/placement/resume");
}

export async function recheck(id: number) {
  await recheckResume(db, id);
  touch("/placement/resume");
}

export async function reviewWithAi(id: number): Promise<{ error?: string }> {
  try {
    await aiReviewResume(db, id);
    touch("/placement/resume");
    return {};
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function deleteResume(id: number) {
  await db.resumeVersion.delete({ where: { id } });
  touch("/placement/resume");
}

// ───────── STAR stories ─────────

const lpKeys = new Set(LEADERSHIP_PRINCIPLES.map((p) => p.key));
const storySchema = z.object({
  title: z.string().trim().min(1, "Give the story a title").max(120),
  situation: z.string().trim().max(2000),
  task: z.string().trim().max(2000),
  action: z.string().trim().max(3000),
  result: z.string().trim().max(2000),
});

export async function saveStory(id: number | null, _: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const p = storySchema.safeParse(Object.fromEntries(["title", "situation", "task", "action", "result"].map((k) => [k, String(form.get(k) ?? "")])));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form" };
  const principles = JSON.stringify(form.getAll("lp").map(String).filter((k) => lpKeys.has(k)));
  if (id) await db.starStory.update({ where: { id }, data: { ...p.data, principles } });
  else await db.starStory.create({ data: { ...p.data, principles } });
  touch("/placement/stories");
  return { ok: true };
}

export async function deleteStory(id: number) {
  await db.starStory.delete({ where: { id } });
  touch("/placement/stories");
}

// ───────── HR ─────────

export async function saveHr(key: string, answer: string) {
  const q = HR_QUESTIONS.find((h) => h.key === key);
  if (!q) throw new Error("Unknown question");
  const a = answer.trim().slice(0, 4000);
  await db.hrAnswer.upsert({ where: { key }, create: { key, question: q.q, answer: a }, update: { answer: a } });
  touch("/placement/hr");
}
