import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { publicUrl } from "./public-url";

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
});
