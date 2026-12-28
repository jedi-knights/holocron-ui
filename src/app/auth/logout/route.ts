import { NextRequest, NextResponse, connection } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { publicUrl } from "@/lib/public-url";

/**
 * Clears the session cookie and redirects to /. Middleware then
 * bounces the user through /auth/login for the next page load.
 *
 * Does NOT revoke the underlying issuer-side session — if the user
 * is still signed in at jk-auth-server, clicking login will complete
 * silently. Revoking at the issuer requires wiring the RFC 7009
 * revocation endpoint; follow-up if truly-signed-out is needed.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  // Request-time: clears cookies on the response.
  await connection();

  const res = NextResponse.redirect(publicUrl(req, "/"));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
