"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, authEnabled, passwordMatches, safeNext, sessionCookie, sessionToken } from "@/lib/auth";

export async function login(_: unknown, form: FormData): Promise<{ error: string } | undefined> {
  const next = safeNext(form.get("next"));
  if (!authEnabled()) redirect(next);
  const pw = form.get("password");
  if (typeof pw !== "string" || !passwordMatches(pw)) {
    await new Promise((r) => setTimeout(r, 800)); // slows guessing
    return { error: "Wrong password." };
  }
  (await cookies()).set(AUTH_COOKIE, sessionToken(), sessionCookie);
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect(authEnabled() ? "/login" : "/");
}
