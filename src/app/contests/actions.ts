"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { syncAll } from "@/lib/sync";
import { analyzeContest } from "@/lib/contest/run";

function refresh() {
  revalidatePath("/contests");
  revalidatePath("/progress");
  revalidatePath("/");
}

export async function setContestFlags(id: number, flags: { registered?: boolean; participated?: boolean; virtual?: boolean }) {
  await db.contest.update({ where: { id }, data: flags });
  refresh();
}

export async function setUpsolveStatus(id: number, status: "TODO" | "DONE" | "SKIPPED") {
  await db.upsolve.update({ where: { id }, data: { status, doneAt: status === "DONE" ? new Date() : null } });
  refresh();
}

export async function reanalyze(id: number) {
  const profile = await db.profile.findUnique({ where: { id: 1 } });
  try {
    await analyzeContest(db, id, { cfHandle: profile?.codeforcesHandle || process.env.CODEFORCES_HANDLE || null });
    refresh();
    return { ok: true as const };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function syncNow() {
  const r = await syncAll(db);
  refresh();
  revalidatePath("/dsa");
  revalidatePath("/revise");
  const lc = r.leetcode && !("error" in r.leetcode) ? r.leetcode : null;
  return {
    at: r.at,
    leetcode: lc ? `LeetCode: ${lc.solved.all} solved, ${lc.autoMarked.length} A2Z auto-marked, best streak ${lc.streak}d` : r.leetcode ? `LeetCode failed: ${(r.leetcode as { error: string }).error}` : "No LeetCode handle",
    codeforces: r.codeforces && "error" in r.codeforces ? r.codeforces.error : r.codeforces ? `Codeforces: rating ${r.codeforces.rating ?? "unrated"}` : "",
    analysis: r.analysis.done.length ? `Analyzed: ${r.analysis.done.join(", ")}` : "",
    failed: r.analysis.failed,
  };
}
