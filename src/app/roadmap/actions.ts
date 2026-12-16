"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateRoadmap } from "@/lib/planner/service";

export async function replanNow() {
  await generateRoadmap(db, "manual re-plan");
  revalidatePath("/roadmap");
  revalidatePath("/");
}

export async function setStepMode(stepId: number, mode: "NORMAL" | "SKIM") {
  z.enum(["NORMAL", "SKIM"]).parse(mode);
  await db.sheetStep.update({ where: { id: stepId }, data: { planMode: mode } });
  await generateRoadmap(db, `step plan changed: ${mode === "SKIM" ? "skimming" : "full"} ${(await db.sheetStep.findUnique({ where: { id: stepId } }))?.title}`);
  revalidatePath("/roadmap");
  revalidatePath("/");
}
