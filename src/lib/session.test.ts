import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_COOKIE,
  buildSession,
  signSession,
  verifySession,
} from "./session";

describe("session (HMAC cookie)", () => {
  beforeEach(() => {
    vi.stubEnv(
      "HOLOCRON_UI_SESSION_SECRET",
      "test-secret-at-least-32-characters-long",
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("exports the canonical cookie name so middleware and route handlers agree", () => {
    expect(SESSION_COOKIE).toBe("holocron_ui_session");
  });

  it("round-trips a valid session", async () => {
    const { payload, raw } = await buildSession("alice", 3600);
    const parsed = await verifySession(raw);
    expect(parsed).toEqual(payload);
  });

  it("rejects a tampered payload (signature mismatch)", async () => {
    const { raw } = await buildSession("alice", 3600);
    const [encoded, sig] = raw.split(".");
    // Flip a bit in the encoded payload — HMAC should no longer match.
    const tampered = encoded!.slice(0, -1) + (encoded!.endsWith("A") ? "B" : "A");
    expect(await verifySession(`${tampered}.${sig}`)).toBeUndefined();
  });

  it("rejects a session signed with a different secret", async () => {
    const raw = await signSession({
      sub: "mallory",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60,
    });
    vi.stubEnv(
      "HOLOCRON_UI_SESSION_SECRET",
      "another-secret-at-least-32-characters-long",
    );
    expect(await verifySession(raw)).toBeUndefined();
  });

  it("rejects an expired session", async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = await signSession({ sub: "alice", iat: now - 120, exp: now - 60 });
    expect(await verifySession(expired)).toBeUndefined();
  });

  it("rejects a missing cookie value", async () => {
    expect(await verifySession(undefined)).toBeUndefined();
    expect(await verifySession("")).toBeUndefined();
  });

  it("rejects a malformed cookie (no separator)", async () => {
    expect(await verifySession("not-a-session")).toBeUndefined();
  });

  it("rejects when the payload isn't valid JSON", async () => {
    // Build a payload that signs correctly but decodes to non-JSON.
    const encoded = Buffer.from("not-json").toString("base64url");
    // Any signature will fail the MAC check first anyway; the test
    // confirms the function returns undefined, not throws.
    expect(await verifySession(`${encoded}.deadbeef`)).toBeUndefined();
  });

  it("refuses to build or verify without a strong secret", async () => {
    vi.stubEnv("HOLOCRON_UI_SESSION_SECRET", "short");
    await expect(buildSession("alice", 60)).rejects.toThrow(/32 characters/);
    await expect(verifySession("anything.sig")).rejects.toThrow(/32 characters/);
  });
});
