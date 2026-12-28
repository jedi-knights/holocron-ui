import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { publicUrl } from "./public-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * Regression: when Next.js binds to [::]:3000 behind a reverse proxy,
 * `req.url` and `req.nextUrl.origin` carry the internal socket URL.
 * `publicUrl` must anchor on the forwarded host/proto headers so
 * Location headers point at a URL the browser can actually reach.
 */
describe("publicUrl", () => {
  it("prefers x-forwarded-host/proto over the request socket URL", () => {
    const req = new NextRequest(
      "http://[::]:3000/auth/callback?code=x&state=y",
      {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "jedi-knights.tech",
        },
      },
    );
    const url = publicUrl(req, "/", "?auth_error=state_cookie_missing");
    expect(url.protocol).toBe("https:");
    expect(url.host).toBe("jedi-knights.tech");
    expect(url.pathname).toBe("/");
    expect(url.search).toBe("?auth_error=state_cookie_missing");
  });

  it("falls back to the request origin when forwarded headers are absent", () => {
    const req = new NextRequest("http://localhost:3000/auth/callback");
    const url = publicUrl(req, "/", "?auth_error=missing_code");
    expect(url.host).toBe("localhost:3000");
    expect(url.pathname).toBe("/");
    expect(url.search).toBe("?auth_error=missing_code");
  });

  it("uses only the left-most value when x-forwarded-* is a comma list", () => {
    // Multiple proxies in the chain append their own entries; the
    // left-most value is what the original client sent.
    const req = new NextRequest("http://[::]:3000/path", {
      headers: {
        "x-forwarded-proto": "https, http",
        "x-forwarded-host": "jedi-knights.tech, jk-api-gateway.fly.dev",
      },
    });
    const url = publicUrl(req, "/holocron");
    expect(url.protocol).toBe("https:");
    expect(url.host).toBe("jedi-knights.tech");
  });

  it("accepts a proto header that already includes the trailing colon", () => {
    const req = new NextRequest("http://[::]:3000/", {
      headers: {
        "x-forwarded-proto": "https:",
        "x-forwarded-host": "jedi-knights.tech",
      },
    });
    const url = publicUrl(req, "/");
    expect(url.protocol).toBe("https:");
  });

  it("ignores empty forwarded headers", () => {
    const req = new NextRequest("http://localhost:3000/", {
      headers: {
        "x-forwarded-proto": "",
        "x-forwarded-host": "",
      },
    });
    const url = publicUrl(req, "/");
    expect(url.host).toBe("localhost:3000");
  });

  it("defaults to https when a forwarded host is present without proto", () => {
    // jk-api-gateway forwards x-forwarded-host but not x-forwarded-proto,
    // so the proxied request arrives on an http internal hop even though
    // the user's browser is on HTTPS. A host alone is a proxy signal —
    // default scheme to https to avoid an http→https rescue by the
    // gateway's force_https.
    const req = new NextRequest("http://[::]:3000/auth/callback", {
      headers: {
        "x-forwarded-host": "jedi-knights.tech",
      },
    });
    const url = publicUrl(req, "/");
    expect(url.protocol).toBe("https:");
    expect(url.host).toBe("jedi-knights.tech");
  });

  it("keeps the request protocol when no forwarded host (local dev)", () => {
    // Without a forwarded host we assume no proxy — honor whatever the
    // request came in on so `pnpm dev` on http://localhost:3000 stays http.
    const req = new NextRequest("http://localhost:3000/auth/callback");
    const url = publicUrl(req, "/");
    expect(url.protocol).toBe("http:");
  });

  it("prepends NEXT_BASE_PATH to in-app paths", () => {
    // Route Handlers do not auto-prepend basePath on `url.pathname = "/"`
    // the way middleware does, so a redirect to "/" without this would
    // emit Location: / and land on the apex Hugo site instead of the
    // dashboard at /holocron/.
    vi.stubEnv("NEXT_BASE_PATH", "/holocron");
    const req = new NextRequest("http://[::]:3000/auth/callback", {
      headers: { "x-forwarded-host": "jedi-knights.tech" },
    });
    const url = publicUrl(req, "/", "?auth_error=state_cookie_missing");
    expect(url.pathname).toBe("/holocron/");
    expect(url.search).toBe("?auth_error=state_cookie_missing");
  });

  it("prepends basePath to deeper paths too", () => {
    vi.stubEnv("NEXT_BASE_PATH", "/holocron");
    const req = new NextRequest("http://[::]:3000/auth/callback");
    const url = publicUrl(req, "/streams/orders");
    expect(url.pathname).toBe("/holocron/streams/orders");
  });

  it("does not double-prepend an already-prefixed path", () => {
    // A caller that happens to pass "/holocron/foo" (e.g. a returnTo
    // that was stored with basePath included) must not become
    // "/holocron/holocron/foo".
    vi.stubEnv("NEXT_BASE_PATH", "/holocron");
    const req = new NextRequest("http://[::]:3000/auth/callback");
    expect(publicUrl(req, "/holocron/foo").pathname).toBe("/holocron/foo");
    expect(publicUrl(req, "/holocron").pathname).toBe("/holocron");
  });

  it("leaves pathname alone when NEXT_BASE_PATH is unset", () => {
    // Local dev / root-mounted deploys must not grow a phantom prefix.
    vi.stubEnv("NEXT_BASE_PATH", "");
    const req = new NextRequest("http://localhost:3000/auth/callback");
    expect(publicUrl(req, "/").pathname).toBe("/");
    expect(publicUrl(req, "/foo").pathname).toBe("/foo");
  });
});
