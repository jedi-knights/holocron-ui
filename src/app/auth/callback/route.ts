import { NextRequest, NextResponse, connection } from "next/server";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { publicUrl } from "@/lib/public-url";
import { exchangeCode, readUserOAuthConfig } from "@/lib/user-oauth";
import { STATE_COOKIE } from "../login/route";

/**
 * OAuth 2.0 authorization_code callback.
 *
 * Validates state against the cookie set by /auth/login, exchanges
 * the code for an access token (server-side only — the secret never
 * travels to the browser), extracts the `sub` claim, and sets the
 * HMAC-signed session cookie. Redirects to the preserved returnTo
 * path on success, to /?error=... on any validation failure.
 */

function badRequest(req: NextRequest, message: string): NextResponse {
  const url = publicUrl(req, "/");
  url.searchParams.set("auth_error", message);
  const res = NextResponse.redirect(url, { status: 302 });
  res.cookies.delete(STATE_COOKIE);
  return res;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // Request-time only: reads code/state from query, consumes the
  // state cookie, calls the issuer, sets the session cookie.
  await connection();

  const code = req.nextUrl.searchParams.get("code");
  const presentedState = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return badRequest(req, oauthError);
  }
  if (!code) {
    return badRequest(req, "missing_code");
  }
  if (!presentedState) {
    return badRequest(req, "missing_state");
  }

  const stateCookie = req.cookies.get(STATE_COOKIE)?.value;
  if (!stateCookie) {
    return badRequest(req, "state_cookie_missing");
  }
  const [expectedState, , returnToEncoded, codeVerifier] = stateCookie.split("|");
  if (!expectedState || expectedState !== presentedState) {
    return badRequest(req, "state_mismatch");
  }
  if (!codeVerifier) {
    return badRequest(req, "code_verifier_missing");
  }
  const returnTo = returnToEncoded ? decodeURIComponent(returnToEncoded) : "/";

  let subject: string | undefined;
  let expiresIn: number;
  try {
    const cfg = readUserOAuthConfig();
    const result = await exchangeCode(cfg, code, codeVerifier, req.signal);
    subject = result.subject;
    expiresIn = result.expiresIn;
  } catch (err) {
    console.error("auth/callback: token exchange failed", err);
    return badRequest(req, "token_exchange_failed");
  }

  // Issue the session cookie. The cookie TTL mirrors the issuer's
  // reported expires_in so the UI reconciles with the token
  // lifetime; expired cookie → middleware bounces through /auth/login
  // again (silent if auth-server's own session is still valid).
  const now = Math.floor(Date.now() / 1000);
  const session = await signSession({
    sub: subject ?? "unknown",
    iat: now,
    exp: now + expiresIn,
  });

  const target = returnTo.startsWith("/") && !returnTo.startsWith("//")
    ? returnTo
    : "/";
  const qIdx = target.indexOf("?");
  const targetPath = qIdx >= 0 ? target.slice(0, qIdx) : target;
  const targetSearch = qIdx >= 0 ? target.slice(qIdx) : "";
  const res = NextResponse.redirect(publicUrl(req, targetPath, targetSearch));
  res.cookies.set({
    name: SESSION_COOKIE,
    value: session,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: expiresIn,
  });
  // One-use state cookie — clear now so a second callback with the
  // same state is rejected.
  res.cookies.delete(STATE_COOKIE);
  return res;
}
