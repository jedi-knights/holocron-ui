import { NextRequest } from "next/server";
import { brokerEventStream } from "@/lib/broker";

/**
 * Re-streams the broker's SSE feed to the browser.
 *
 * The browser opens an EventSource against this route, so the admin
 * credential stays server-side and no CORS origin has to be configured
 * on the broker.
 *
 * No route segment config here: with cacheComponents enabled a route
 * handler is already uncached by default, and "force-dynamic" is
 * rejected outright by the build.
 */

/**
 * Sent when this route is reachable but the broker's stream is not.
 *
 * The response status stays 200 in that case, because a non-200 makes
 * EventSource give up permanently instead of retrying an auth or
 * startup blip. But "the proxy answered" is not "the broker is live",
 * so the client is told which one it got rather than being left to
 * infer liveness from the transport opening.
 */
const UPSTREAM_DOWN = "upstream.down";

function downFrame(detail: string): string {
  return `event: ${UPSTREAM_DOWN}\ndata: ${JSON.stringify({ detail })}\n\nretry: 5000\n\n`;
}

export async function GET(req: NextRequest) {
  let upstream: Response;
  try {
    upstream = await brokerEventStream(req.signal);
  } catch (err) {
    return new Response(downFrame((err as Error).message), {
      status: 200,
      headers: sseHeaders(),
    });
  }

  if (!upstream.ok || !upstream.body) {
    return new Response(downFrame(`broker returned ${upstream.status}`), {
      status: 200,
      headers: sseHeaders(),
    });
  }

  return new Response(upstream.body, { status: 200, headers: sseHeaders() });
}

function sseHeaders(): HeadersInit {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform",
    Connection: "keep-alive",
    // Proxies that buffer will defeat the whole point of a live stream.
    "X-Accel-Buffering": "no",
  };
}
