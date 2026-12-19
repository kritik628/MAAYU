"use server";

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { GoogleGenAI } from "@google/genai";
import { geminiErrorMessage, geminiModel, resetAiClients } from "@/lib/ai/senior";
import { plausibleKey, setEnvVar } from "@/lib/env-file";

export type ConnectState = { ok: boolean; message: string } | null;

const envPath = () => path.join(/*turbopackIgnore: true*/ process.cwd(), ".env");

async function writeEnv(vars: Record<string, string | null>) {
  let text = await readFile(envPath(), "utf8").catch(() => "");
  for (const [k, v] of Object.entries(vars)) text = setEnvVar(text, k, v);
  await writeFile(envPath(), text, "utf8");
  for (const [k, v] of Object.entries(vars)) {
    if (v === null) delete process.env[k];
    else process.env[k] = v;
  }
  resetAiClients();
  revalidatePath("/", "layout");
}

/** Test the key with one tiny Gemini call, then save it to .env on this laptop. The key never leaves the server. */
export async function connectGemini(_: ConnectState, form: FormData): Promise<ConnectState> {
  const key = String(form.get("key") ?? "").trim();
  if (!plausibleKey(key)) return { ok: false, message: "That doesn't look like an API key. Copy the whole key from AI Studio (it usually starts with AIza)." };
  try {
    const res = await new GoogleGenAI({ apiKey: key }).models.generateContent({ model: geminiModel(), contents: "Reply with just: OK" });
    if (!res.text) throw new Error("empty reply");
  } catch (e) {
    return { ok: false, message: geminiErrorMessage(e) };
  }
  await writeEnv({ GEMINI_API_KEY: key, AI_PROVIDER: "gemini" });
  return { ok: true, message: "Connected. Jaanu now thinks with Gemini: chat, mocks, reviews and analysis." };
}

export async function disconnectGemini(): Promise<void> {
  await writeEnv({ GEMINI_API_KEY: null, AI_PROVIDER: null });
}
