import type { PrismaClient } from "@prisma/client";
import { parseJsonArray } from "@/lib/db";
import { daysUntil } from "@/lib/time";
import { reviewResume, lastAiModel } from "@/lib/ai/senior";
import { CORE_LPS, HR_QUESTIONS } from "@/lib/mocks/core";
import { checkResume, dayBeforeChecklist, type ResumeCheck } from "./core";

async function seasonDaysLeft(db: PrismaClient, now: Date) {
  const p = await db.profile.findUnique({ where: { id: 1 }, select: { placementSeasonStart: true } });
  return p ? daysUntil(p.placementSeasonStart, now) : 120;
}

const milestonesFor = (db: PrismaClient) =>
  db.milestone.findMany({ orderBy: { sortOrder: "asc" }, select: { key: true, title: true, resumeClaim: true, status: true } });

export async function saveResume(db: PrismaClient, text: string, now = new Date()) {
  const check = checkResume(text, await milestonesFor(db), await seasonDaysLeft(db, now));
  const r = await db.resumeVersion.create({ data: { text, checkJson: JSON.stringify(check) } });
  return r.id;
}

/** Re-run the deterministic check (milestone statuses change). */
export async function recheckResume(db: PrismaClient, id: number, now = new Date()) {
  const r = await db.resumeVersion.findUniqueOrThrow({ where: { id } });
  const check = checkResume(r.text, await milestonesFor(db), await seasonDaysLeft(db, now));
  await db.resumeVersion.update({ where: { id }, data: { checkJson: JSON.stringify(check) } });
  return check;
}

export async function aiReviewResume(db: PrismaClient, id: number) {
  const r = await db.resumeVersion.findUniqueOrThrow({ where: { id } });
  const [ms, profile] = await Promise.all([
    db.milestone.findMany({ orderBy: { sortOrder: "asc" }, select: { title: true, resumeClaim: true, status: true, evidenceNote: true } }),
    db.profile.findUnique({ where: { id: 1 }, select: { college: true, degree: true, gradYear: true, cgpa: true, leetcodeHandle: true } }),
  ]);
  const review = await reviewResume(r.text, { profile, milestones: ms });
  await db.resumeVersion.update({ where: { id }, data: { reviewJson: JSON.stringify(review), reviewModel: lastAiModel() } });
}

/** Unverified claims on the latest resume (for Today, the mentor and checklists). */
export async function resumeRisk(db: PrismaClient) {
  const r = await db.resumeVersion.findFirst({ orderBy: { createdAt: "desc" }, select: { checkJson: true, createdAt: true } });
  if (!r) return null;
  const check = JSON.parse(r.checkJson) as ResumeCheck;
  const ms = await db.milestone.findMany({ select: { key: true, status: true } });
  const status = new Map(ms.map((m) => [m.key, m.status]));
  // Use live milestone statuses, not the ones at check time.
  const risky = check.claims.filter((c) => c.onResume && (status.get(c.key) ?? c.status) !== "VERIFIED");
  return { unverified: risky.length, notStarted: risky.filter((c) => (status.get(c.key) ?? c.status) === "NOT_STARTED").length, checkedAt: r.createdAt };
}

export async function checklistFor(db: PrismaClient, companyId: number, event: "OA" | "INTERVIEW") {
  const [c, risk, stories, hr, profile] = await Promise.all([
    db.targetCompany.findUniqueOrThrow({ where: { id: companyId } }),
    resumeRisk(db),
    db.starStory.findMany({ select: { principles: true, situation: true, task: true, action: true, result: true } }),
    db.hrAnswer.findMany({ where: { answer: { not: "" } }, select: { key: true } }),
    db.profile.findUnique({ where: { id: 1 }, select: { weakTopics: true } }),
  ]);
  const covered = new Set(stories.filter((s) => s.situation && s.task && s.action && s.result).flatMap((s) => parseJsonArray(s.principles)));
  const answered = new Set(hr.map((h) => h.key));
  return dayBeforeChecklist({
    event,
    company: c.name,
    tier: c.tier,
    companyId: c.id,
    researched: !!c.processNotes,
    unverifiedClaims: risk?.unverified ?? 0,
    storiesMissing: CORE_LPS.filter((k) => !covered.has(k)).length,
    hrUnanswered: HR_QUESTIONS.filter((h) => !answered.has(h.key)).length,
    weakTopics: parseJsonArray(profile?.weakTopics ?? "[]"),
  });
}
