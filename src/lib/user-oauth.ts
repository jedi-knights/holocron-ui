import "server-only";
import crypto from "node:crypto";

/**
 * OAuth 2.0 authorization_code helper for user sign-in.
 *
 * Distinct concern from lib/oidc.ts: that module runs the
 * client_credentials grant for the UI's server-to-broker admin API
 * calls. THIS module runs the authorization_code grant for the
 * browser-facing sign-in flow. The two use different OAuth clients
 * at the issuer so the admin-API bearer and the "user is signed in"
 * assertion never cross — losing one does not compromise the other.
 */

type UserOAuthConfig = {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Optional extra scope the sign-in flow requests. The UI itself
   *  does not need admin:* on the user's token — the UI holds its
   *  own client_credentials token — but adding minimal scope here
   *  lets auth-server emit a meaningful token. */
  scope?: string;
};

export function readUserOAuthConfig(): UserOAuthConfig {
  const authorizationUrl = must("HOLOCRON_UI_AUTH_AUTHORIZATION_URL");
  const tokenUrl = must("HOLOCRON_UI_AUTH_TOKEN_URL");
  const clientId = must("HOLOCRON_UI_AUTH_CLIENT_ID");
  const clientSecret = must("HOLOCRON_UI_AUTH_CLIENT_SECRET");
  const redirectUri = must("HOLOCRON_UI_AUTH_REDIRECT_URI");
  const scope = process.env.HOLOCRON_UI_AUTH_SCOPES?.trim() || "openid";
  return { authorizationUrl, tokenUrl, clientId, clientSecret, redirectUri, scope };
}

function must(name: string): string {
  const v = process.env[name];
  if (!v || v.length === 0) {
    throw new Error(`user-oauth: ${name} must be set`);
  }
  return v;
}

/** Returns a URL-safe random hex string of the given byte length. */
export function randomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

/** Builds the authorize-endpoint URL the browser should be redirected
 *  to. Caller stores `state` + `nonce` in a short-lived cookie and
 *  verifies them on the callback. */
export function buildAuthorizationUrl(
  cfg: UserOAuthConfig,
  state: string,
  nonce: string,
): string {
  const u = new URL(cfg.authorizationUrl);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", cfg.clientId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  if (cfg.scope) u.searchParams.set("scope", cfg.scope);
  u.searchParams.set("state", state);
  u.searchParams.set("nonce", nonce);
  return u.toString();
}

export type ExchangeResult = {
  accessToken: string;
  expiresIn: number;
  subject?: string;
};

type TokenResponse = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
};

type OAuthErrorResponse = {
  error?: string;
  error_description?: string;
};

/** Exchanges the authorization code for an access token. Server-side
 *  only — the client_secret must never travel to the browser. */
export async function exchangeCode(
  cfg: UserOAuthConfig,
  code: string,
  signal?: AbortSignal,
): Promise<ExchangeResult> {
  const form = new URLSearchParams();
  form.set("grant_type", "authorization_code");
  form.set("code", code);
  form.set("redirect_uri", cfg.redirectUri);
  form.set("client_id", cfg.clientId);
  form.set("client_secret", cfg.clientSecret);

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
    signal,
  });

  const body = await res.text();
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const parsed = JSON.parse(body) as OAuthErrorResponse;
      if (parsed.error) {
        msg = `${parsed.error}: ${parsed.error_description ?? ""}`.trim();
      }
    } catch {
      /* non-JSON body falls through */
    }
    throw new Error(`user-oauth: token exchange failed: ${msg}`);
  }

  let parsed: TokenResponse;
  try {
    parsed = JSON.parse(body) as TokenResponse;
  } catch (cause) {
    throw new Error(
      `user-oauth: decode token response: ${(cause as Error).message}`,
    );
  }
  if (!parsed.access_token) {
    throw new Error("user-oauth: token endpoint returned no access_token");
  }
  if (!parsed.expires_in || parsed.expires_in <= 0) {
    throw new Error(
      `user-oauth: token endpoint returned non-positive expires_in=${parsed.expires_in}`,
    );
  }

  // Extract the sub claim from the JWT payload so we can echo it in
  // the session cookie. Signature is NOT verified here — the server
  // we just talked to is the issuer and we trust the HTTPS channel;
  // this `sub` is purely for audit display in the UI.
  const subject = extractSubject(parsed.access_token);
  return {
    accessToken: parsed.access_token,
    expiresIn: parsed.expires_in,
    subject,
  };
}

/** Best-effort JWT sub extraction. Returns undefined when the token
 *  isn't a 3-segment JWT or the payload isn't decodable JSON. */
function extractSubject(token: string): string | undefined {
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  try {
    const padded = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const payload = JSON.parse(
      Buffer.from(padded + pad, "base64").toString("utf8"),
    ) as { sub?: string };
    return typeof payload.sub === "string" ? payload.sub : undefined;
  } catch {
    return undefined;
  }
}
