import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetAdminTokenCache, getAdminToken } from "./oidc";

// The OIDC module reads process.env at every call so these tests
// mutate env via vi.stubEnv + vi.unstubAllEnvs and always reset the
// module-scope cache so each case starts cold.

describe("getAdminToken (oidc)", () => {
  beforeEach(() => {
    _resetAdminTokenCache();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    _resetAdminTokenCache();
  });

  it("returns undefined when HOLOCRON_OAUTH_TOKEN_URL is unset (feature opt-out)", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "");
    const token = await getAdminToken();
    expect(token).toBeUndefined();
  });

  it("throws when TOKEN_URL is set but CLIENT_ID/SECRET is missing", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "");
    await expect(getAdminToken()).rejects.toThrow(/CLIENT_ID|CLIENT_SECRET/);
  });

  it("fetches an access token with the expected form parameters", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "holocron-ui-client");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "s3cret");
    vi.stubEnv("HOLOCRON_OAUTH_RESOURCE", "https://jk-holocron.internal");
    vi.stubEnv("HOLOCRON_OAUTH_SCOPES", "admin:*,produce:events");

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "tok.abc",
            token_type: "Bearer",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const token = await getAdminToken();

    expect(token).toBe("tok.abc");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchSpy.mock.calls[0]!;
    expect(calledUrl).toBe("https://auth.example.com/token");
    expect(init?.method).toBe("POST");
    const body = new URLSearchParams(init?.body as string);
    expect(body.get("grant_type")).toBe("client_credentials");
    expect(body.get("client_id")).toBe("holocron-ui-client");
    expect(body.get("client_secret")).toBe("s3cret");
    expect(body.get("resource")).toBe("https://jk-holocron.internal");
    // Comma-delimited env must be normalised to space-joined OAuth scope.
    expect(body.get("scope")).toBe("admin:* produce:events");
  });

  it("caches the token across calls within the refresh window", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "c");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "s");

    // A fresh Response per call — Response bodies can only be read
    // once, so a shared instance across invocations trips an
    // "already-read" error the second time around.
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ access_token: "tok", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    await getAdminToken();
    await getAdminToken();
    await getAdminToken();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("refreshes when the cached token is near expiry", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "c");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "s");

    // expires_in 1s + 30s refresh leeway ⇒ cache is stale immediately.
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ access_token: "short-lived", expires_in: 1 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    await getAdminToken();
    await getAdminToken();
    await getAdminToken();

    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("deduplicates concurrent cache-miss fetches into one upstream request", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "c");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "s");

    // Resolve all parallel callers with the same response.
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve(
                new Response(
                  JSON.stringify({
                    access_token: "shared",
                    expires_in: 3600,
                  }),
                  {
                    status: 200,
                    headers: { "Content-Type": "application/json" },
                  },
                ),
              ),
            10,
          ),
        ),
    );

    const tokens = await Promise.all([
      getAdminToken(),
      getAdminToken(),
      getAdminToken(),
      getAdminToken(),
      getAdminToken(),
    ]);

    expect(tokens).toEqual([
      "shared",
      "shared",
      "shared",
      "shared",
      "shared",
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("surfaces the issuer's RFC 6749 §5.2 error code", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "c");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "wrong");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "invalid_client",
          error_description: "bad secret",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(getAdminToken()).rejects.toThrow(/invalid_client/);
  });

  it("rejects a 200 response missing access_token", async () => {
    vi.stubEnv("HOLOCRON_OAUTH_TOKEN_URL", "https://auth.example.com/token");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_ID", "c");
    vi.stubEnv("HOLOCRON_OAUTH_CLIENT_SECRET", "s");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ token_type: "Bearer", expires_in: 60 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(getAdminToken()).rejects.toThrow(/access_token/);
  });
});
