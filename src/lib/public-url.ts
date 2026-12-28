import "server-only";
import type { NextRequest } from "next/server";

/**
 * Builds a URL that targets an in-app path on the public origin the
 * user's browser actually sees.
 *
 * Public-origin sources, in priority order:
 *
 * 1. `HOLOCRON_UI_PUBLIC_ORIGIN` env var (recommended for every
 *    non-local deploy, e.g. `https://jedi-knights.tech`). When set,
 *    host and protocol both come from it — side-steps every
 *    proxy-header guessing game.
 *
 * 2. `x-forwarded-host` + `x-forwarded-proto`. jk-api-gateway forwards
 *    the host header but its `x-forwarded-proto` reflects the internal
 *    hop (`http`) rather than the user-facing scheme. We treat a
 *    forwarded host as proof that TLS was terminated upstream and
 *    default to `https:` regardless of what the proto header says;
 *    the only `http` proto we honor is one that arrives with NO
 *    forwarded host (local-dev http-proxy scenario).
 *
 * 3. `req.nextUrl` as it came in. Last resort — local dev where
 *    Next.js binds directly to localhost.
 *
 * basePath handling is independent of the origin. Route Handlers do
 * NOT re-prepend `basePath` when you set `url.pathname = "/"`. We read
 * `NEXT_PUBLIC_BASE_PATH` (which `next.config.ts` inlines into the
 * server bundle at build time via its `env:` block — unlike
 * `NEXT_BASE_PATH` itself, which lives in the Docker build stage only
 * and reads as undefined at runtime) and prepend manually.
 */
export function publicUrl(
  req: NextRequest,
  pathname: string,
  search: string = "",
): URL {
  const url = req.nextUrl.clone();
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  url.pathname = prefixBasePath(basePath, pathname);
  url.search = search;

  const explicit = process.env.HOLOCRON_UI_PUBLIC_ORIGIN;
  if (explicit) {
    try {
      const origin = new URL(explicit);
      url.protocol = origin.protocol;
      url.hostname = origin.hostname;
      url.port = origin.port;
      return url;
    } catch {
      // Malformed env value — fall through to header-based detection.
    }
  }

  const host = firstHeader(req, "x-forwarded-host");
  const proto = firstHeader(req, "x-forwarded-proto");
  if (host) {
    // Forwarded host => behind a proxy that terminated TLS => https.
    // The proto header can lie here (jk-api-gateway sends `http`
    // reflecting the internal hop), so it is intentionally ignored
    // when a forwarded host is present.
    url.protocol = "https:";
    const colon = host.indexOf(":");
    if (colon >= 0) {
      url.hostname = host.slice(0, colon);
      url.port = host.slice(colon + 1);
    } else {
      url.hostname = host;
      url.port = "";
    }
  } else if (proto) {
    // No forwarded host but a proto was sent (unusual local-dev proxy
    // shape) — honor it verbatim.
    url.protocol = proto.endsWith(":") ? proto : `${proto}:`;
  }

  return url;
}

function prefixBasePath(basePath: string, pathname: string): string {
  if (!basePath) return pathname;
  if (pathname.startsWith(`${basePath}/`) || pathname === basePath) {
    return pathname;
  }
  if (!pathname.startsWith("/")) {
    return pathname;
  }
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
