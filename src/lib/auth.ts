/**
 * Lock for Jaanu. Off by default (nothing changes on your own laptop until you turn it on).
 * Two ways in, either or both:
 * - Google sign-in, limited to the emails in ALLOWED_EMAIL (needs GOOGLE_CLIENT_ID/SECRET);
 * - one app password (APP_PASSWORD).
 *
 * The cookie holds an HMAC of a fixed label keyed by a server secret, so it can't be forged.
 * Changing that secret (AUTH_SECRET, or APP_PASSWORD when that's the secret) signs every device out.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE = "senior_auth";
export const AUTH_MAX_AGE = 30 * 24 * 3600; // 30 days

export function googleEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && allowedEmails().length);
}

export function passwordEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export function authEnabled(): boolean {
  return passwordEnabled() || googleEnabled();
}

export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAIL ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function secret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSWORD || process.env.GOOGLE_CLIENT_SECRET || "";
}

export function sessionToken(): string {
  return createHmac("sha256", secret()).update("senior-session-v1").digest("hex");
}

/** Constant-time string compare (hashing first makes lengths equal). */
function same(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export function passwordMatches(input: string): boolean {
  return passwordEnabled() && same(input, process.env.APP_PASSWORD ?? "");
}

export function validSession(cookie: string | undefined): boolean {
  if (!authEnabled()) return true;
  return Boolean(cookie) && same(cookie!, sessionToken());
}

/** Only same-site relative paths, so the login flow can't bounce you to another site. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export const sessionCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: AUTH_MAX_AGE,
};
