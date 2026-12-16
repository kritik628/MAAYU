import type { PrismaClient } from "@prisma/client";
import { istYmd } from "@/lib/planner/service";
import { mockSchedule, type MockKind } from "./core";

export async function loadMockSchedule(db: PrismaClient, now = new Date()) {
  const [profile, done, companies] = await Promise.all([
    db.profile.findUnique({ where: { id: 1 }, select: { placementSeasonStart: true } }),
    db.mockInterview.findMany({ where: { status: "DONE" }, select: { kind: true, finishedAt: true, overall: true, mode: true } }),
    db.targetCompany.findMany({ where: { OR: [{ oaAt: { gte: now } }, { interviewAt: { gte: now } }] } }),
  ]);
  const today = istYmd(now);
  const seasonStart = istYmd(profile?.placementSeasonStart ?? new Date(now.getTime() + 120 * 86400e3));
  const slots = mockSchedule({
    today,
    seasonStart,
    history: done.map((d) => ({ date: istYmd(d.finishedAt!), kind: d.kind as MockKind, overall: d.overall })),
    companies: companies.flatMap((c) =>
      ([[c.oaAt, "OA"], [c.interviewAt, "INTERVIEW"]] as const)
        .filter((e): e is readonly [Date, "OA" | "INTERVIEW"] => !!e[0] && e[0] >= now)
        .map(([d, event]) => ({ id: c.id, name: c.name, tier: c.tier, date: istYmd(d), event })),
    ),
  });
  const twoWeeksAgo = istYmd(new Date(now.getTime() - 14 * 86400e3));
  const humansRecent = done.filter((d) => d.mode === "HUMAN" && istYmd(d.finishedAt!) >= twoWeeksAgo).length;
  return { today, seasonStart, slots, humansRecent };
}
