/**
 * Google sign-in (OpenID Connect, authorization-code flow with PKCE), without extra libraries.
 * Only identity is requested (openid email): no Gmail, Drive or contacts access.
 */
import { createHash, randomBytes } from "node:crypto";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const FLOW_COOKIE = "senior_oauth";
export const CALLBACK_PATH = "/api/auth/google/callback";

const b64url = (b: Buffer) => b.toString("base64url");

export function newFlow() {
  const verifier = b64url(randomBytes(32));
  return {
    state: b64url(randomBytes(24)),
    verifier,
    challenge: b64url(createHash("sha256").update(verifier).digest()),
  };
}

/** The address Google sends you back to: this server's own origin, as the browser sees it. */
export function callbackUrl(headers: Headers, fallbackOrigin: string): string {
  if (process.env.APP_URL) return new URL(CALLBACK_PATH, process.env.APP_URL).toString();
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  const proto = headers.get("x-forwarded-proto") ?? new URL(fallbackOrigin).protocol.replace(":", "");
  return host ? `${proto}://${host}${CALLBACK_PATH}` : new URL(CALLBACK_PATH, fallbackOrigin).toString();
}

export function authorizeUrl(o: { clientId: string; redirectUri: string; state: string; challenge: string; loginHint?: string }): string {
  const u = new URL(GOOGLE_AUTH_URL);
  u.search = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: "code",
    scope: "openid email",
    state: o.state,
    code_challenge: o.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    ...(o.loginHint ? { login_hint: o.loginHint } : {}),
  }).toString();
  return u.toString();
}

export interface IdClaims {
  iss?: string;
  aud?: string;
  exp?: number;
  email?: string;
  email_verified?: boolean | string;
}

/** Reads the ID token's claims. It comes straight from Google's token endpoint over TLS, so the
 * transport authenticates it (OpenID Connect Core 3.1.3.7); the claims are still checked below. */
export function decodeIdToken(idToken: string): IdClaims | null {
  const part = idToken.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as IdClaims;
  } catch {
    return null;
  }
}

export type Verdict = { ok: true; email: string } | { ok: false; reason: "invalid" | "unverified" | "not-allowed" };

export function checkClaims(c: IdClaims | null, o: { clientId: string; allowed: string[]; nowSec: number }): Verdict {
  if (!c || c.aud !== o.clientId || !["accounts.google.com", "https://accounts.google.com"].includes(c.iss ?? "") || !c.exp || c.exp < o.nowSec) {
    return { ok: false, reason: "invalid" };
  }
  if (!c.email || !(c.email_verified === true || c.email_verified === "true")) return { ok: false, reason: "unverified" };
  const email = c.email.toLowerCase();
  return o.allowed.includes(email) ? { ok: true, email } : { ok: false, reason: "not-allowed" };
}
