import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, allowedEmails, googleEnabled, safeNext, sessionCookie, sessionToken } from "@/lib/auth";
import { FLOW_COOKIE, GOOGLE_TOKEN_URL, checkClaims, decodeIdToken } from "@/lib/google-auth";

/** Relative redirect: the browser stays on whichever address it used (localhost, 127.0.0.1, Tailscale). */
const go = (path: string) => new NextResponse(null, { status: 307, headers: { Location: path } });

/** Step 2: Google sends the browser back here with a one-time code. */
export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const res = go(`/login?error=${reason}`);
    res.cookies.delete({ name: FLOW_COOKIE, path: "/api/auth/google" });
    return res;
  };
  if (!googleEnabled()) return fail("off");

  let flow: { state: string; verifier: string; redirectUri: string; next: string };
  try {
    flow = JSON.parse(req.cookies.get(FLOW_COOKIE)?.value ?? "");
  } catch {
    return fail("expired");
  }
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return fail("cancelled");
  const code = p.get("code");
  if (!code || !flow.state || p.get("state") !== flow.state) return fail("expired");

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: flow.redirectUri,
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }),
    cache: "no-store",
  }).catch(() => null);
  if (!tokenRes?.ok) return fail("google");
  const { id_token } = (await tokenRes.json()) as { id_token?: string };

  const verdict = checkClaims(decodeIdToken(id_token ?? ""), {
    clientId: process.env.GOOGLE_CLIENT_ID!,
    allowed: allowedEmails(),
    nowSec: Math.floor(Date.now() / 1000),
  });
  if (!verdict.ok) return fail(verdict.reason);

  const res = go(safeNext(flow.next));
  res.cookies.set(AUTH_COOKIE, sessionToken(), sessionCookie);
  res.cookies.delete({ name: FLOW_COOKIE, path: "/api/auth/google" });
  return res;
}
