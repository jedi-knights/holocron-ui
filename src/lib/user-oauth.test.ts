import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import {
  buildAuthorizationUrl,
  exchangeCode,
  pkceCodeChallenge,
  pkceCodeVerifier,
  randomToken,
  readUserOAuthConfig,
} from "./user-oauth";

describe("user-oauth", () => {
  beforeEach(() => {
    vi.stubEnv(
      "HOLOCRON_UI_AUTH_AUTHORIZATION_URL",
      "https://auth.example.com/oauth/authorize",
    );
    vi.stubEnv(
      "HOLOCRON_UI_AUTH_TOKEN_URL",
      "https://auth.example.com/oauth/token",
    );
    vi.stubEnv("HOLOCRON_UI_AUTH_CLIENT_ID", "holocron-ui-signin");
    vi.stubEnv("HOLOCRON_UI_AUTH_CLIENT_SECRET", "s3cret");
    vi.stubEnv(
      "HOLOCRON_UI_AUTH_REDIRECT_URI",
      "https://ui.example.com/auth/callback",
    );
    vi.stubEnv("HOLOCRON_UI_AUTH_SCOPES", "openid");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("readUserOAuthConfig", () => {
    it("reads every mandatory env var", () => {
      const cfg = readUserOAuthConfig();
      expect(cfg.authorizationUrl).toBe("https://auth.example.com/oauth/authorize");
      expect(cfg.tokenUrl).toBe("https://auth.example.com/oauth/token");
      expect(cfg.clientId).toBe("holocron-ui-signin");
      expect(cfg.clientSecret).toBe("s3cret");
      expect(cfg.redirectUri).toBe("https://ui.example.com/auth/callback");
      expect(cfg.scope).toBe("openid");
    });

    it("defaults scope to 'openid' when HOLOCRON_UI_AUTH_SCOPES is unset", () => {
      vi.stubEnv("HOLOCRON_UI_AUTH_SCOPES", "");
      expect(readUserOAuthConfig().scope).toBe("openid");
    });

    it("throws when a mandatory env is missing", () => {
      vi.stubEnv("HOLOCRON_UI_AUTH_CLIENT_SECRET", "");
      expect(() => readUserOAuthConfig()).toThrow(/CLIENT_SECRET/);
    });
  });

  describe("buildAuthorizationUrl", () => {
    it("emits the canonical RFC 6749 §4.1.1 query plus RFC 7636 PKCE", () => {
      const cfg = readUserOAuthConfig();
      const url = new URL(
        buildAuthorizationUrl(cfg, "state123", "nonce456", "chall789"),
      );
      expect(url.origin + url.pathname).toBe(
        "https://auth.example.com/oauth/authorize",
      );
      expect(url.searchParams.get("response_type")).toBe("code");
      expect(url.searchParams.get("client_id")).toBe("holocron-ui-signin");
      expect(url.searchParams.get("redirect_uri")).toBe(
        "https://ui.example.com/auth/callback",
      );
      expect(url.searchParams.get("scope")).toBe("openid");
      expect(url.searchParams.get("state")).toBe("state123");
      expect(url.searchParams.get("nonce")).toBe("nonce456");
      // PKCE — jk-auth-server requires S256
      expect(url.searchParams.get("code_challenge")).toBe("chall789");
      expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    });
  });

  describe("pkce", () => {
    it("pkceCodeVerifier produces an RFC 7636 §4.1 unreserved-chars string of >= 43 chars", () => {
      const v = pkceCodeVerifier();
      expect(v.length).toBeGreaterThanOrEqual(43);
      expect(v.length).toBeLessThanOrEqual(128);
      // base64url charset — no padding, +/= replaced
      expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/);
    });

    it("pkceCodeVerifier returns distinct values on repeated calls", () => {
      expect(pkceCodeVerifier()).not.toBe(pkceCodeVerifier());
    });

    it("pkceCodeChallenge computes base64url(SHA-256(verifier)) per RFC 7636 §4.2", () => {
      const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"; // RFC 7636 §4.6 example
      const expected = crypto
        .createHash("sha256")
        .update(verifier)
        .digest("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      expect(pkceCodeChallenge(verifier)).toBe(expected);
      // RFC 7636 §4.6 publishes the exact challenge for this verifier
      expect(pkceCodeChallenge(verifier)).toBe(
        "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      );
    });
  });

  describe("randomToken", () => {
    it("returns a hex string of the requested byte length", () => {
      const t = randomToken(16);
      expect(t).toMatch(/^[0-9a-f]{32}$/);
    });
    it("produces distinct values on repeated calls", () => {
      const a = randomToken();
      const b = randomToken();
      expect(a).not.toBe(b);
    });
  });

  describe("exchangeCode", () => {
    it("POSTs the RFC 6749 §4.1.3 form and returns the access token", async () => {
      // A real JWT payload: {sub: "svc-42"} base64url'd in the middle segment.
      const payloadB64 = Buffer.from(JSON.stringify({ sub: "svc-42" }))
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const jwt = `header.${payloadB64}.sig`;

      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: jwt,
            token_type: "Bearer",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const cfg = readUserOAuthConfig();
      const result = await exchangeCode(cfg, "auth-code-xyz", "verifier-abc");

      expect(result.accessToken).toBe(jwt);
      expect(result.expiresIn).toBe(3600);
      expect(result.subject).toBe("svc-42");

      const [url, init] = spy.mock.calls[0]!;
      expect(url).toBe("https://auth.example.com/oauth/token");
      expect(init?.method).toBe("POST");
      const form = new URLSearchParams(init?.body as string);
      expect(form.get("grant_type")).toBe("authorization_code");
      expect(form.get("code")).toBe("auth-code-xyz");
      expect(form.get("redirect_uri")).toBe(
        "https://ui.example.com/auth/callback",
      );
      expect(form.get("client_id")).toBe("holocron-ui-signin");
      expect(form.get("client_secret")).toBe("s3cret");
      // PKCE verifier returned on token exchange
      expect(form.get("code_verifier")).toBe("verifier-abc");
    });

    it("returns undefined subject when access_token isn't a JWT", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "opaque-not-a-jwt",
            expires_in: 60,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      const cfg = readUserOAuthConfig();
      const result = await exchangeCode(cfg, "code", "verifier");
      expect(result.subject).toBeUndefined();
    });

    it("surfaces RFC 6749 §5.2 error codes", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "invalid_grant",
            error_description: "code already redeemed",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      );
      const cfg = readUserOAuthConfig();
      await expect(
        exchangeCode(cfg, "stale-code", "verifier"),
      ).rejects.toThrow(/invalid_grant/);
    });

    it("rejects a 200 response missing access_token", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ token_type: "Bearer", expires_in: 60 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      const cfg = readUserOAuthConfig();
      await expect(
        exchangeCode(cfg, "code", "verifier"),
      ).rejects.toThrow(/access_token/);
    });
  });
});
