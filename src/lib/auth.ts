/**
 * Optional single-password lock for a deployed copy. Set APP_PASSWORD to turn it on;
 * leave it empty locally and nothing changes.
 *
 * The cookie holds an HMAC of a fixed label keyed by the password, so it can't be forged
 * without the password, and changing APP_PASSWORD signs every device out.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE = "senior_auth";
export const AUTH_MAX_AGE = 30 * 24 * 3600; // 30 days

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export function sessionToken(): string {
  return createHmac("sha256", process.env.APP_PASSWORD ?? "").update("senior-session-v1").digest("hex");
}

/** Constant-time string compare (hashing first makes lengths equal). */
function same(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export function passwordMatches(input: string): boolean {
  return authEnabled() && same(input, process.env.APP_PASSWORD ?? "");
}

export function validSession(cookie: string | undefined): boolean {
  if (!authEnabled()) return true;
  return Boolean(cookie) && same(cookie!, sessionToken());
}

/** Only same-site relative paths, so the login form can't bounce you to another site. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}
