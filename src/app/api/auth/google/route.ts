import { NextResponse, type NextRequest } from "next/server";
import { allowedEmails, googleEnabled, safeNext } from "@/lib/auth";
import { FLOW_COOKIE, authorizeUrl, callbackUrl, newFlow } from "@/lib/google-auth";

/** Step 1: send the browser to Google's account picker. */
export async function GET(req: NextRequest) {
  if (!googleEnabled()) return new NextResponse(null, { status: 307, headers: { Location: "/login" } });
  const flow = newFlow();
  const redirectUri = callbackUrl(req.headers, req.url);
  const res = NextResponse.redirect(
    authorizeUrl({ clientId: process.env.GOOGLE_CLIENT_ID!, redirectUri, state: flow.state, challenge: flow.challenge, loginHint: allowedEmails()[0] }),
  );
  // Short-lived, httpOnly: ties the callback to this browser (state) and to this request (PKCE).
  res.cookies.set(FLOW_COOKIE, JSON.stringify({ state: flow.state, verifier: flow.verifier, redirectUri, next: safeNext(req.nextUrl.searchParams.get("next")) }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return res;
}
