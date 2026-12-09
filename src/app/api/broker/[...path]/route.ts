import { NextRequest } from "next/server";
import { BrokerError, brokerGet } from "@/lib/broker";
import { isAllowedPath } from "@/lib/paths";

/**
 * Read-only proxy to the broker's inspection API.
 *
 * One catch-all rather than a handler per resource: every route is a
 * GET returning JSON, so the only per-path logic is the allowlist in
 * lib/broker.ts.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path } = await ctx.params;
  const joined = path.join("/");

  if (!isAllowedPath(joined)) {
    return Response.json(
      { error: `path not permitted: ${joined}` },
      { status: 404 },
    );
  }

  // Forward only the query parameters the records route understands.
  // Echoing the whole query string would let a caller smuggle
  // arbitrary parameters to the admin host.
  const allowed = new URLSearchParams();
  for (const key of ["from", "limit"]) {
    const v = req.nextUrl.searchParams.get(key);
    if (v !== null) allowed.set(key, v);
  }

  try {
    const data = await brokerGet<unknown>(joined, allowed, req.signal);
    return Response.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof BrokerError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
