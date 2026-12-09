import "server-only";

/**
 * Server-side access to one broker's inspection API.
 *
 * The browser never talks to the broker directly. Holocron's own
 * --admin-cors-origin flag says so outright ("production dashboards
 * should proxy server-side instead") and rejects "*". Proxying also
 * keeps the admin credential out of the bundle: the token below is
 * read from the server environment and attached here, never shipped to
 * the client.
 */

/** Base URL of the broker's admin listener, e.g. http://127.0.0.1:9094 */
function baseUrl(): string {
  const raw = process.env.HOLOCRON_ADMIN_URL ?? "http://127.0.0.1:9094";
  return raw.replace(/\/+$/, "");
}

/**
 * Bearer credential for the inspection API, when the broker was started
 * with an auth verifier or API keys. Absent is valid: a broker run with
 * --admin-allow-anonymous expects no Authorization header.
 */
function token(): string | undefined {
  const t = process.env.HOLOCRON_ADMIN_TOKEN;
  return t && t.length > 0 ? t : undefined;
}

export class BrokerError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "BrokerError";
  }
}

/**
 * GET one inspection-API path. `path` is relative to /api/v1 and must
 * already have passed isAllowedPath.
 */
export async function brokerGet<T>(
  path: string,
  search?: URLSearchParams,
  signal?: AbortSignal,
): Promise<T> {
  const qs = search && [...search].length > 0 ? `?${search}` : "";
  const url = `${baseUrl()}/api/v1/${path}${qs}`;
  const auth = token();

  let res: Response;
  try {
    res = await fetch(url, {
      headers: auth ? { Authorization: `Bearer ${auth}` } : undefined,
      // Always hit the broker: every value here is live state, and a
      // cached /overview is a dashboard that lies.
      cache: "no-store",
      signal,
    });
  } catch (cause) {
    // A connection error is the common case in development (no broker
    // running yet), so name it rather than surfacing a bare TypeError.
    throw new BrokerError(
      503,
      `cannot reach broker at ${baseUrl()}: ${(cause as Error).message}`,
    );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new BrokerError(
      res.status,
      body.trim() || `${res.status} ${res.statusText}`,
    );
  }
  return (await res.json()) as T;
}

/** Opens the broker's SSE stream for re-streaming to the browser. */
export async function brokerEventStream(
  signal?: AbortSignal,
): Promise<Response> {
  const auth = token();
  return fetch(`${baseUrl()}/api/v1/events`, {
    headers: {
      Accept: "text/event-stream",
      ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
    },
    cache: "no-store",
    signal,
  });
}

export { baseUrl as brokerBaseUrl };
