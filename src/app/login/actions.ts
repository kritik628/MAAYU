"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, AUTH_MAX_AGE, authEnabled, passwordMatches, safeNext, sessionToken } from "@/lib/auth";

export async function login(_: unknown, form: FormData): Promise<{ error: string } | undefined> {
  const next = safeNext(form.get("next"));
  if (!authEnabled()) redirect(next);
  const pw = form.get("password");
  if (typeof pw !== "string" || !passwordMatches(pw)) {
    await new Promise((r) => setTimeout(r, 800)); // slows guessing
    return { error: "Wrong password." };
  }
  (await cookies()).set(AUTH_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_MAX_AGE,
  });
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect(authEnabled() ? "/login" : "/");
}
