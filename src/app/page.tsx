import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import OverviewPage from "./OverviewPage.client";

// Force request-time rendering. Without this Next.js prerenders the
// page at build time (when HOLOCRON_UI_AUTH_AUTHORIZATION_URL is
// unset in the build env) and caches the authenticated-looking shell;
// runtime env reads here never fire for a cached response.
export const dynamic = "force-dynamic";

/**
 * Server shell for the index page.
 *
 * The Edge middleware normally gates every request against the
 * session cookie, but Next.js serves prerendered static shells for
 * fully-cacheable routes before middleware runs. Reading cookies in
 * a server component here forces this route request-time and gates
 * it independently of middleware — so even under partial
 * prerendering, an unauth'd visitor sees a redirect to /auth/login
 * rather than a cached empty shell.
 *
 * The client-side dashboard lives in OverviewPage.client.tsx — same
 * surface the file used to have before this split. Nothing else
 * needed to change.
 */
export default async function IndexPage(): Promise<React.ReactElement> {
  // Feature gate matches the middleware: without issuer config, let
  // the page render unauthenticated so fly-proxy development keeps
  // working without a session.
  if (process.env.HOLOCRON_UI_AUTH_AUTHORIZATION_URL) {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE)?.value;
    const session = await verifySession(sessionCookie);
    if (!session) {
      redirect("/auth/login?returnTo=%2F");
    }
  }
  return <OverviewPage />;
}
