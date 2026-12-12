import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Edge gate for every non-auth, non-static route. When the signed
 * session cookie is absent or invalid, redirect to /auth/login with
 * returnTo preserved so the user lands back where they came from.
 *
 * Deliberately permissive on static assets (/_next/static,
 * favicons, apple-touch icons, OpenGraph / Twitter preview images):
 * caching infra treats them as public and the broker's admin data
 * never travels through them.
 */

const AUTH_PATHS = ["/auth/login", "/auth/callback", "/auth/logout"];
const PUBLIC_ASSET_PATTERNS = [
  /^\/_next\//,
  /^\/favicon\.ico$/,
  /^\/favicon\.svg$/,
  /^\/icon\.svg/,
  /^\/apple-icon/,
  /^\/opengraph-image/,
  /^\/twitter-image/,
  /^\/robots\.txt$/,
  /^\/manifest\.webmanifest$/,
];

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  // Feature gate: when the sign-in flow isn't configured (no issuer
  // URL set), pass every request through transparently. Covers two
  // cases without breakage: local dev that hasn't set env, and the
  // private fly-proxy deployment that doesn't need browser auth.
  // The moment HOLOCRON_UI_AUTH_AUTHORIZATION_URL is set, enforcement
  // flips on for every route not in the allowlist below.
  if (!process.env.HOLOCRON_UI_AUTH_AUTHORIZATION_URL) {
    return NextResponse.next();
  }

  if (AUTH_PATHS.includes(pathname)) {
    return NextResponse.next();
  }
  if (PUBLIC_ASSET_PATTERNS.some((rx) => rx.test(pathname))) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (await verifySession(cookie)) {
    return NextResponse.next();
  }

  // Preserve the attempted path + query so /auth/callback can bounce
  // the user back after sign-in. basePath is prepended by Next.js on
  // emitted URLs so it stays out of pathname here; the returnTo we
  // record should be the within-app path only.
  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/auth/login";
  loginUrl.search = `?returnTo=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Match every route; the body handles auth / static exemptions.
  // The matcher syntax below excludes the Next.js compile-time asset
  // paths so middleware never runs on them in production.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
