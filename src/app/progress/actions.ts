"use server";

import { runWeeklyReview } from "@/lib/mentor/weekly";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { lastAiModel, AiUnavailableError, progressTake } from "@/lib/ai/senior";
import { getProgress } from "@/lib/progress/queries";
import Anthropic from "@anthropic-ai/sdk";

/** Ask Senior for an honest read of the dashboard. Stored in AiReview (kind PROGRESS). */
export async function askSenior(): Promise<{ ok: true } | { error: string }> {
  const p = await getProgress();
  const profile = await db.profile.findUnique({ where: { id: 1 }, select: { primaryGoal: true, dsaLevel: true, strengths: true, weakTopics: true, biggestProblem: true } });
  const input = {
    today: p.today,
    daysToPlacementSeason: p.daysLeft,
    goal: profile?.primaryGoal,
    selfReported: { dsaLevel: profile?.dsaLevel, strengths: profile?.strengths, weakTopics: profile?.weakTopics, biggestProblem: profile?.biggestProblem },
    leetcode: { solved: p.lcSolved, bestStreakThisYear: p.lcStreak },
    activity: { submissionsLast7Days: p.last7, activeDaysLast30: p.activeLast30, currentStreak: p.streak },
    a2z: { ...p.sheet, solvedPerWeekLast12: p.weeks.map((w) => w.solved), steps: p.stepRows.map((s) => `${s.order}. ${s.title}: ${s.solved}/${s.total}`) },
    contests: { leetcode: p.ratings.LEETCODE, codeforces: p.hasCfHandle ? p.ratings.CODEFORCES : "no handle set" },
    weakTopicsComputed: p.weakTopics,
    readiness: p.readiness.map((r) => ({ tier: r.tier, score: r.score, dragging: r.dragging.map((d) => `${d.label}: ${d.note}`) })),
    notMeasuredYet: ["daily plan completion (Phase 3)", "CS fundamentals quizzes (Phase 5)", "mock interviews (Phase 5)"],
  };
  try {
    const out = await progressTake(input);
    await db.aiReview.create({ data: { kind: "PROGRESS", refId: p.today, model: lastAiModel(), inputJson: JSON.stringify(input), outputJson: JSON.stringify(out) } });
    revalidatePath("/progress");
    return { ok: true };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { error: e.message };
    if (e instanceof Anthropic.AuthenticationError) return { error: "Anthropic rejected the API key (401). Check ANTHROPIC_API_KEY (or set GEMINI_API_KEY as a fallback)." };
    if (e instanceof Anthropic.RateLimitError) return { error: "Rate limited by Anthropic. Try again in a minute." };
    if (e instanceof Anthropic.APIError) return { error: `Anthropic API error ${e.status}: ${e.message}` };
    return { error: (e as Error).message };
  }
}

export async function requestWeeklyReview(): Promise<{ ok: true } | { error: string }> {
  try {
    await runWeeklyReview(db);
    revalidatePath("/progress");
    revalidatePath("/roadmap");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    if (e instanceof AiUnavailableError) return { error: e.message };
    return { error: (e as Error).message };
  }
}
