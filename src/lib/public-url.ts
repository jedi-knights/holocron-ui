import "server-only";
import type { NextRequest } from "next/server";

/**
 * Builds a URL that targets an in-app path on the public origin the
 * user's browser actually sees.
 *
 * Three signals that `req.url` / `req.nextUrl` alone get wrong when
 * Next.js runs behind Fly + jk-api-gateway, and what we do about each:
 *
 * 1. **Host.** The server binds on `[::]:3000`, so `req.url` carries
 *    `http://[::]:3000/...`. We read `x-forwarded-host` (set by Fly's
 *    edge, preserved by jk-api-gateway) and overwrite hostname+port on
 *    the cloned URL. Port is set separately — assigning only `url.host`
 *    leaves the original `:3000` in place.
 *
 * 2. **Protocol.** jk-api-gateway forwards `x-forwarded-host` but does
 *    NOT forward `x-forwarded-proto`, so the cloned URL's protocol is
 *    `http:` from the internal hop even though the user is on HTTPS.
 *    Rather than emit `http://jedi-knights.tech/...` and rely on the
 *    gateway's `force_https` redirect to rescue it, we default to
 *    `https:` whenever a forwarded host IS present (indicates a proxy
 *    terminated TLS upstream). An explicit `x-forwarded-proto` still
 *    wins if the proxy chain ever starts sending it.
 *
 * 3. **basePath.** Route Handlers (unlike middleware) do NOT re-prepend
 *    `basePath` when you set `url.pathname = "/"`. For a build with
 *    `basePath=/holocron`, a redirect to pathname `/` would emit
 *    `Location: /` — which on the apex site is the Hugo marketing page,
 *    not the dashboard. We read `NEXT_BASE_PATH` (the build arg this
 *    repo sets in `next.config.ts`) and prepend it manually.
 */
export function publicUrl(
  req: NextRequest,
  pathname: string,
  search: string = "",
): URL {
  const url = req.nextUrl.clone();
  const basePath = process.env.NEXT_BASE_PATH ?? "";
  url.pathname = prefixBasePath(basePath, pathname);
  url.search = search;

  const proto = firstHeader(req, "x-forwarded-proto");
  const host = firstHeader(req, "x-forwarded-host");
  if (proto) {
    url.protocol = proto.endsWith(":") ? proto : `${proto}:`;
  } else if (host) {
    // No explicit x-forwarded-proto (jk-api-gateway's current shape),
    // but a forwarded host means we're behind a proxy that terminates
    // TLS; default public scheme to https to avoid a http→https hop.
    url.protocol = "https:";
  }
  if (host) {
    const colon = host.indexOf(":");
    if (colon >= 0) {
      url.hostname = host.slice(0, colon);
      url.port = host.slice(colon + 1);
    } else {
      url.hostname = host;
      url.port = "";
    }
  }

  return url;
}

function prefixBasePath(basePath: string, pathname: string): string {
  if (!basePath) return pathname;
  if (pathname.startsWith(`${basePath}/`) || pathname === basePath) {
    // Already prefixed — do not double-prepend.
    return pathname;
  }
  if (!pathname.startsWith("/")) {
    return pathname;
  }
  // "/" under basePath "/holocron" becomes "/holocron/", not "/holocron".
  if (pathname === "/") return `${basePath}/`;
  return `${basePath}${pathname}`;
}

function firstHeader(req: NextRequest, name: string): string | undefined {
  const raw = req.headers.get(name);
  if (!raw) return undefined;
  // X-Forwarded-* are comma-separated when multiple proxies append;
  // the left-most value is the original client-facing one.
  const first = raw.split(",")[0]?.trim();
  return first ? first : undefined;
}
