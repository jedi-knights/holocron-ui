import { NextRequest, NextResponse, connection } from "next/server";
import {
  buildAuthorizationUrl,
  pkceCodeChallenge,
  pkceCodeVerifier,
  randomToken,
  readUserOAuthConfig,
} from "@/lib/user-oauth";

/** Short-lived cookie that carries CSRF state between /auth/login
 *  and /auth/callback. 10 minutes is enough slack for human
 *  consent-screen interaction but short enough that an abandoned
 *  flow doesn't leave stale state sitting around. */
const STATE_COOKIE = "holocron_ui_oauth_state";
const STATE_TTL_SECONDS = 10 * 60;

/** Keeps returnTo to within-app paths. Anything with a scheme or
 *  pointing at an absolute origin is replaced with "/" so a crafted
 *  returnTo cannot phish via open-redirect through this endpoint. */
function safeReturnTo(raw: string | null): string {
  if (!raw) return "/";
  if (!raw.startsWith("/")) return "/";
  // Reject protocol-relative URLs that would be routed to another host.
  if (raw.startsWith("//")) return "/";
  return raw;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // Opts this route into request-time rendering under
  // nextConfig.cacheComponents — the handler reads env secrets,
  // sets cookies, and generates random state per-request.
  await connection();

  const cfg = readUserOAuthConfig();
  const state = randomToken();
  const nonce = randomToken();
  const codeVerifier = pkceCodeVerifier();
  const codeChallenge = pkceCodeChallenge(codeVerifier);
  const returnTo = safeReturnTo(req.nextUrl.searchParams.get("returnTo"));

  // Cookie payload is "state|nonce|returnTo|codeVerifier" — HttpOnly
  // so the browser does not expose it to JS, Secure so it never
  // crosses an HTTP boundary, SameSite=Lax so the top-level redirect
  // from auth-server carries it back. Short Max-Age bounds replay.
  // The code_verifier must come back to the callback as-is for the
  // issuer to verify SHA-256(verifier) == challenge; keeping it in
  // the cookie rather than a server-side store keeps the UI stateless.
  const value = [
    state,
    nonce,
    encodeURIComponent(returnTo),
    codeVerifier,
  ].join("|");

  const url = buildAuthorizationUrl(cfg, state, nonce, codeChallenge);
  const res = NextResponse.redirect(url);
  res.cookies.set({
    name: STATE_COOKIE,
    value,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: STATE_TTL_SECONDS,
  });
  return res;
}

export { STATE_COOKIE };
