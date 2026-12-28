import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { publicUrl } from "./public-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("publicUrl", () => {
  describe("HOLOCRON_UI_PUBLIC_ORIGIN (explicit origin)", () => {
    it("wins over the request socket URL", () => {
      vi.stubEnv("HOLOCRON_UI_PUBLIC_ORIGIN", "https://jedi-knights.tech");
      const req = new NextRequest(
        "http://[::]:3000/auth/callback?code=x&state=y",
      );
      const url = publicUrl(req, "/", "?auth_error=state_cookie_missing");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
      expect(url.pathname).toBe("/");
      expect(url.search).toBe("?auth_error=state_cookie_missing");
    });

    it("wins over conflicting x-forwarded-* headers", () => {
      // If the proxy chain is misconfigured and tries to force another
      // origin, the explicit env var is authoritative.
      vi.stubEnv("HOLOCRON_UI_PUBLIC_ORIGIN", "https://jedi-knights.tech");
      const req = new NextRequest("http://[::]:3000/", {
        headers: {
          "x-forwarded-proto": "http",
          "x-forwarded-host": "attacker.example.com",
        },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
    });

    it("preserves an explicit port in the configured origin", () => {
      vi.stubEnv("HOLOCRON_UI_PUBLIC_ORIGIN", "https://example.com:8443");
      const req = new NextRequest("http://[::]:3000/");
      const url = publicUrl(req, "/");
      expect(url.host).toBe("example.com:8443");
    });

    it("falls through to header-based detection when the env value is malformed", () => {
      vi.stubEnv("HOLOCRON_UI_PUBLIC_ORIGIN", "not-a-url");
      const req = new NextRequest("http://[::]:3000/", {
        headers: { "x-forwarded-host": "jedi-knights.tech" },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
    });
  });

  describe("header-based detection (fallback)", () => {
    it("forces https when a forwarded host is present, regardless of proto", () => {
      // jk-api-gateway forwards host but sends x-forwarded-proto=http
      // reflecting the internal hop. Treat the forwarded host alone as
      // proof that TLS was terminated upstream.
      const req = new NextRequest("http://[::]:3000/auth/callback", {
        headers: {
          "x-forwarded-proto": "http",
          "x-forwarded-host": "jedi-knights.tech",
        },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
    });

    it("forces https when a forwarded host is present without proto", () => {
      const req = new NextRequest("http://[::]:3000/auth/callback", {
        headers: { "x-forwarded-host": "jedi-knights.tech" },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
    });

    it("uses only the left-most value when x-forwarded-* is a comma list", () => {
      const req = new NextRequest("http://[::]:3000/path", {
        headers: {
          "x-forwarded-proto": "https, http",
          "x-forwarded-host": "jedi-knights.tech, jk-api-gateway.fly.dev",
        },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
      expect(url.host).toBe("jedi-knights.tech");
    });

    it("ignores an empty x-forwarded-host", () => {
      const req = new NextRequest("http://localhost:3000/", {
        headers: { "x-forwarded-host": "", "x-forwarded-proto": "" },
      });
      const url = publicUrl(req, "/");
      expect(url.host).toBe("localhost:3000");
      expect(url.protocol).toBe("http:");
    });

    it("honors x-forwarded-proto when no forwarded host is present", () => {
      // Unusual local-dev proxy shape (TLS-terminating reverse proxy
      // that doesn't rewrite Host): proto alone is the only signal.
      const req = new NextRequest("http://[::]:3000/", {
        headers: { "x-forwarded-proto": "https" },
      });
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("https:");
    });

    it("keeps the request protocol when nothing is set (local dev)", () => {
      const req = new NextRequest("http://localhost:3000/auth/callback");
      const url = publicUrl(req, "/");
      expect(url.protocol).toBe("http:");
      expect(url.host).toBe("localhost:3000");
    });
  });

  describe("basePath (NEXT_PUBLIC_BASE_PATH)", () => {
    it("prepends basePath to a root path", () => {
      // Route Handlers do not auto-prepend basePath on `url.pathname = "/"`
      // the way middleware does. Without this a redirect to "/" lands
      // on the apex site, not the dashboard at /holocron/.
      vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/holocron");
      const req = new NextRequest("http://[::]:3000/auth/callback", {
        headers: { "x-forwarded-host": "jedi-knights.tech" },
      });
      const url = publicUrl(req, "/", "?auth_error=state_cookie_missing");
      expect(url.pathname).toBe("/holocron/");
      expect(url.search).toBe("?auth_error=state_cookie_missing");
    });

    it("prepends basePath to deeper paths", () => {
      vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/holocron");
      const req = new NextRequest("http://[::]:3000/auth/callback");
      const url = publicUrl(req, "/streams/orders");
      expect(url.pathname).toBe("/holocron/streams/orders");
    });

    it("does not double-prepend an already-prefixed path", () => {
      vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/holocron");
      const req = new NextRequest("http://[::]:3000/auth/callback");
      expect(publicUrl(req, "/holocron/foo").pathname).toBe("/holocron/foo");
      expect(publicUrl(req, "/holocron").pathname).toBe("/holocron");
    });

    it("leaves pathname alone when basePath is unset", () => {
      vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
      const req = new NextRequest("http://localhost:3000/auth/callback");
      expect(publicUrl(req, "/").pathname).toBe("/");
      expect(publicUrl(req, "/foo").pathname).toBe("/foo");
    });
  });
});
