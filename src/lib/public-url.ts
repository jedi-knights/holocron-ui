import "server-only";
import type { NextRequest } from "next/server";

/**
 * Builds a NextURL that targets an in-app path on the public origin
 * the user's browser actually sees.
 *
 * Why not just `new URL(path, req.url)` or `req.nextUrl.clone()`? When
 * Next.js listens on `[::]:3000` behind a reverse proxy (as holocron-ui
 * does on Fly — `HOSTNAME=::`, `PORT=3000`, reached via jk-api-gateway
 * at `https://jedi-knights.tech/holocron/...`), `req.url` and
 * `req.nextUrl.origin` carry the internal bind address `http://[::]:3000`.
 * Serializing that into a Location header produces a URL the browser
 * cannot reach and renders as "This site can't be reached."
 *
 * Fly's edge and jk-api-gateway set `x-forwarded-proto` and
 * `x-forwarded-host` when proxying, so we anchor the redirect on those
 * when present and fall back to the parsed URL's origin only for the
 * local-dev / no-proxy case.
 *
 * We return a cloned `NextURL` (not a plain `URL`) so Next.js continues
 * to prepend `basePath` automatically when the response is serialized —
 * `basePath=/holocron` means a redirect to pathname `/` emits a
 * Location of `/holocron/`, not bare `/` (which would land on the
 * apex site, not the dashboard).
 */
export function publicUrl(
  req: NextRequest,
  pathname: string,
  search: string = "",
): URL {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;

  const proto = firstHeader(req, "x-forwarded-proto");
  const host = firstHeader(req, "x-forwarded-host");
  if (proto) url.protocol = proto.endsWith(":") ? proto : `${proto}:`;
  if (host) {
    // Set hostname and port independently — assigning `url.host` alone
    // leaves the original socket port in place (e.g. `host =
    // "jedi-knights.tech"` on a URL bound to `:3000` keeps `host` as
    // `jedi-knights.tech:3000`, which breaks the Location header).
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

function firstHeader(req: NextRequest, name: string): string | undefined {
  const raw = req.headers.get(name);
  if (!raw) return undefined;
  // X-Forwarded-* are comma-separated when multiple proxies append;
  // the left-most value is the original client-facing one.
  const first = raw.split(",")[0]?.trim();
  return first ? first : undefined;
}
