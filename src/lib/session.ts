/**
 * HMAC-signed browser-session cookie for holocron-ui.
 *
 * The cookie attests that a user signed in via jk-auth-server's
 * authorization_code flow — nothing more. It does NOT carry the
 * user's access token; the UI's server-side code talks to the
 * broker with its own client_credentials token (see lib/oidc.ts),
 * separating "user is allowed in the UI" from "UI is allowed on
 * the admin API."
 *
 * Format on the wire: <base64url(payload)>.<base64url(hmac-sha256)>
 * Payload: JSON { sub: string, exp: number (epoch seconds), iat }.
 *
 * Signing key: HOLOCRON_UI_SESSION_SECRET (must be ≥ 32 bytes of
 * entropy). Rotating the secret invalidates all outstanding sessions,
 * which is the intended lever if a session is suspected compromised.
 *
 * Implementation uses Web Crypto so the module runs in both Node
 * (API routes) and the Edge runtime (middleware) without branching.
 */

export const SESSION_COOKIE = "holocron_ui_session";

export type SessionPayload = {
  sub: string;
  iat: number;
  exp: number;
};

type SignedSession = {
  payload: SessionPayload;
  raw: string;
};

function sessionSecretBytes(): Uint8Array {
  const s = process.env.HOLOCRON_UI_SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error(
      "session: HOLOCRON_UI_SESSION_SECRET must be set to >= 32 characters of entropy",
    );
  }
  return new TextEncoder().encode(s);
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    sessionSecretBytes() as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function b64urlEncode(input: Uint8Array | string): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  // btoa requires a binary string; build it in one pass.
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Encode + sign a payload. Returns the cookie-safe string. */
export async function signSession(payload: SessionPayload): Promise<string> {
  const encoded = b64urlEncode(JSON.stringify(payload));
  const key = await hmacKey();
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encoded)),
  );
  return `${encoded}.${b64urlEncode(mac)}`;
}

/**
 * Parse + verify a cookie value. Returns the payload on success,
 * undefined on any signature / shape / expiry failure. Never throws
 * — malformed cookies surface as "not signed in" so middleware stays
 * on the sign-in redirect path rather than bubbling 500s to the
 * browser.
 */
export async function verifySession(
  cookie: string | undefined,
): Promise<SessionPayload | undefined> {
  if (!cookie) return undefined;
  const dot = cookie.indexOf(".");
  if (dot < 1 || dot === cookie.length - 1) return undefined;
  const encoded = cookie.slice(0, dot);
  const sig = cookie.slice(dot + 1);

  let presented: Uint8Array;
  try {
    presented = b64urlDecode(sig);
  } catch {
    return undefined;
  }

  const key = await hmacKey();
  const ok = await crypto.subtle.verify(
    "HMAC",
    key,
    presented as BufferSource,
    new TextEncoder().encode(encoded),
  );
  if (!ok) return undefined;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(
      new TextDecoder().decode(b64urlDecode(encoded)),
    ) as SessionPayload;
  } catch {
    return undefined;
  }
  if (
    typeof payload.sub !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    return undefined;
  }
  if (Math.floor(Date.now() / 1000) >= payload.exp) return undefined;
  return payload;
}

/** Visible-for-testing. Builds a session cookie for the given subject
 *  that expires `ttlSeconds` from now. */
export async function buildSession(
  sub: string,
  ttlSeconds: number,
): Promise<SignedSession> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { sub, iat: now, exp: now + ttlSeconds };
  return { payload, raw: await signSession(payload) };
}
