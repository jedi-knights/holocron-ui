import "server-only";

/**
 * Server-side OIDC client for the broker's inspection API.
 *
 * Fetches RS256 access tokens via RFC 6749 §4.4 client_credentials
 * with the RFC 8707 resource indicator — the same shape the Go SDK's
 * sdk/oidc.Source uses, so the admin tokens this module mints are
 * accepted by the exact same JWKSVerifier that the broker's wire
 * listener consults. Caches the current token and refreshes it 30s
 * before `exp` so a token racing expiry never leaves the module and
 * triggers a 401 on the wire.
 *
 * Opt-in. When HOLOCRON_OAUTH_TOKEN_URL is unset the module returns
 * undefined from getAdminToken(); callers fall back to the static
 * HOLOCRON_ADMIN_TOKEN (legacy) path.
 *
 * Concurrency: Node is single-threaded, but multiple concurrent
 * requests can land during the window between an invalidation and
 * the first fetch returning. A single in-flight promise deduplicates
 * so the token endpoint sees one request per refresh window.
 */

type CachedToken = {
  token: string;
  // Absolute epoch ms when the token is treated as expired. Set to
  // (issuer-reported exp - refreshLeewayMs) so the cache invalidates
  // before the server-side clock does.
  expiresAt: number;
};

/** Pre-fetch this many ms before the server-reported exp. */
const refreshLeewayMs = 30_000;

/** Bound outbound HTTP to the token endpoint. */
const tokenFetchTimeoutMs = 10_000;

let cached: CachedToken | undefined;
let inFlight: Promise<CachedToken> | undefined;

type OidcConfig = {
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  resource?: string;
  scope?: string;
};

/** Reads the OIDC env at every call so a Fly secret rotation during
 *  the process lifetime takes effect on the next refresh.  Returns
 *  undefined when the feature is not opted into. */
function readConfig(): OidcConfig | undefined {
  const tokenUrl = process.env.HOLOCRON_OAUTH_TOKEN_URL;
  if (!tokenUrl) return undefined;
  const clientId = process.env.HOLOCRON_OAUTH_CLIENT_ID;
  const clientSecret = process.env.HOLOCRON_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "oidc: HOLOCRON_OAUTH_TOKEN_URL is set but HOLOCRON_OAUTH_CLIENT_ID or HOLOCRON_OAUTH_CLIENT_SECRET is missing",
    );
  }
  const resource = process.env.HOLOCRON_OAUTH_RESOURCE;
  const scopes = process.env.HOLOCRON_OAUTH_SCOPES;
  // Accept either comma- or space-delimited scope lists for friendliness
  // in shell env assignments; join with space per RFC 6749.
  const scope = scopes
    ? scopes
        .split(/[,\s]+/)
        .filter(Boolean)
        .join(" ")
    : undefined;
  return { tokenUrl, clientId, clientSecret, resource, scope };
}

/**
 * Returns a bearer token for the broker's admin listener, fetching
 * one if the cache is empty or near expiry. Returns undefined when
 * the OIDC feature is not configured — the caller can then fall back
 * to the legacy HOLOCRON_ADMIN_TOKEN static path.
 */
export async function getAdminToken(
  signal?: AbortSignal,
): Promise<string | undefined> {
  const cfg = readConfig();
  if (!cfg) return undefined;

  const now = Date.now();
  if (cached && now < cached.expiresAt) {
    return cached.token;
  }
  // Deduplicate concurrent refreshes: multiple route handlers that
  // all hit the cache miss at once should share one token fetch.
  if (!inFlight) {
    inFlight = fetchToken(cfg, signal)
      .then((fresh) => {
        cached = fresh;
        return fresh;
      })
      .finally(() => {
        inFlight = undefined;
      });
  }
  const fresh = await inFlight;
  return fresh.token;
}

/** Visible-for-testing. Clears the module-scope cache so tests can
 *  observe a cold fetch without having to tear down the module. */
export function _resetAdminTokenCache(): void {
  cached = undefined;
  inFlight = undefined;
}

type TokenResponse = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
};

type OAuthErrorResponse = {
  error?: string;
  error_description?: string;
};

async function fetchToken(
  cfg: OidcConfig,
  parentSignal?: AbortSignal,
): Promise<CachedToken> {
  const form = new URLSearchParams();
  form.set("grant_type", "client_credentials");
  form.set("client_id", cfg.clientId);
  form.set("client_secret", cfg.clientSecret);
  if (cfg.resource) form.set("resource", cfg.resource);
  if (cfg.scope) form.set("scope", cfg.scope);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), tokenFetchTimeoutMs);
  // If the parent cancels (e.g. the inbound request's signal fires),
  // propagate so we don't keep an orphan fetch running.
  const onParentAbort = () => controller.abort();
  parentSignal?.addEventListener("abort", onParentAbort);

  let res: Response;
  try {
    res = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
      signal: controller.signal,
    });
  } catch (cause) {
    throw new Error(
      `oidc: fetch token from ${cfg.tokenUrl}: ${(cause as Error).message}`,
    );
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener("abort", onParentAbort);
  }

  const body = await res.text();
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const parsed = JSON.parse(body) as OAuthErrorResponse;
      if (parsed.error) {
        msg = `${parsed.error}: ${parsed.error_description ?? ""}`.trim();
      }
    } catch {
      /* non-JSON error body falls through to the status text */
    }
    throw new Error(`oidc: token endpoint returned ${msg}`);
  }

  let parsed: TokenResponse;
  try {
    parsed = JSON.parse(body) as TokenResponse;
  } catch (cause) {
    throw new Error(`oidc: decode token response: ${(cause as Error).message}`);
  }

  if (!parsed.access_token) {
    throw new Error("oidc: token endpoint returned no access_token");
  }
  if (!parsed.expires_in || parsed.expires_in <= 0) {
    throw new Error(
      `oidc: token endpoint returned non-positive expires_in=${parsed.expires_in}`,
    );
  }

  const expiresAt = Date.now() + parsed.expires_in * 1000 - refreshLeewayMs;
  return { token: parsed.access_token, expiresAt };
}
