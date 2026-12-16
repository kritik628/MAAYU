import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authEnabled, validSession } from "@/lib/auth";

/**
 * Password lock for a deployed copy (only when APP_PASSWORD is set). Runs before every
 * page, API route and server action except static assets, the app icons and:
 * - /login itself;
 * - /api/cron/sync, which checks its own CRON_SECRET.
 */
export function proxy(request: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || pathname === "/api/cron/sync") return NextResponse.next();
  if (validSession(request.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();

  // Pages: send to the login form and come back afterwards. Everything else: plain 401.
  const isPage = request.method === "GET" && !pathname.startsWith("/api/") && (request.headers.get("accept") ?? "").includes("text/html");
  if (!isPage) return new NextResponse("Locked", { status: 401 });
  const url = new URL("/login", request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|apple-icon|manifest.webmanifest|favicon.ico).*)"],
};
