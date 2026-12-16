"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { COMPANY_TIER } from "@/lib/enums";

const list = z
  .string()
  .optional()
  .transform((s) => JSON.stringify((s ?? "").split(",").map((x) => x.trim()).filter(Boolean)));
const opt = z
  .string()
  .optional()
  .transform((s) => (s?.trim() ? s.trim() : null));

const profileSchema = z.object({
  name: z.string().trim().min(1),
  college: z.string().trim().min(1),
  degree: z.string().trim().min(1),
  gradYear: z.coerce.number().int().min(2000).max(2100).nullable().catch(null),
  placementSeasonStart: z.string().date(),
  primaryGoal: z.string().trim().min(1),
  language: z.string().trim().min(1),
  dsaLevel: z.string().trim().min(1),
  leetcodeHandle: opt,
  codeforcesHandle: opt,
  strengths: list,
  weakTopics: list,
  biggestProblem: opt,
  notes: opt,
  dailyHoursDefault: z.coerce.number().min(0).max(16),
  cgpa: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().min(0).max(10).nullable()).catch(null),
});

export async function saveProfile(_: unknown, form: FormData) {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const { placementSeasonStart, ...rest } = parsed.data;
  const data = { ...rest, placementSeasonStart: new Date(`${placementSeasonStart}T00:00:00+05:30`) };
  await db.profile.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  revalidatePath("/profile");
  revalidatePath("/placement");
  revalidatePath("/");
  return { ok: true, savedAt: Date.now() };
}

const targetSchema = z.object({
  name: z.string().trim().min(1).max(80),
  tier: z.enum(COMPANY_TIER),
  avgCtcLpa: z.coerce.number().min(0).max(500).nullable().catch(null),
  cgpaCutoff: z.coerce.number().min(0).max(10).nullable().catch(null),
  status: z.enum(["NOT_APPLIED", "APPLIED", "OA", "INTERVIEW", "OFFER", "REJECTED"]),
});

export async function saveTarget(id: number | null, input: z.input<typeof targetSchema>) {
  const data = targetSchema.parse({
    ...input,
    avgCtcLpa: input.avgCtcLpa === "" ? null : input.avgCtcLpa,
    cgpaCutoff: input.cgpaCutoff === "" ? null : input.cgpaCutoff,
  });
  if (id) await db.targetCompany.update({ where: { id }, data });
  else {
    const max = await db.targetCompany.aggregate({ _max: { sortOrder: true } });
    await db.targetCompany.create({ data: { ...data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  }
  revalidatePath("/profile");
  revalidatePath("/placement");
}

export async function deleteTarget(id: number) {
  await db.targetCompany.delete({ where: { id } });
  revalidatePath("/profile");
  revalidatePath("/placement");
}
