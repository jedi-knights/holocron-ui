import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Serve under a URL prefix when running behind a path-based gateway
  // (e.g. https://jk-api-gateway.fly.dev/holocron/). Set NEXT_BASE_PATH
  // (not NEXT_PUBLIC_*) at build time so Next.js rewrites every
  // emitted asset URL, API route, and link to include the prefix. An
  // unset value yields the historical root-mounted behavior for
  // local-dev and fly-proxy access.
  basePath: process.env.NEXT_BASE_PATH ?? "",
  // Mirror basePath into a NEXT_PUBLIC_ var so client bundles can
  // prepend it to raw fetch() / EventSource URLs. Next's basePath
  // rewrites Link and asset URLs automatically but does not touch
  // anything the app hands to fetch() or `new EventSource(...)` —
  // those resolve against the page's origin and bypass the prefix.
  env: {
    NEXT_PUBLIC_BASE_PATH: process.env.NEXT_BASE_PATH ?? "",
  },
  // Emit a self-contained server bundle with only the node_modules it
  // actually reaches, so the container image does not have to carry a
  // full install. Without this the runtime stage would need the whole
  // dependency tree copied in.
  output: "standalone",
  // cacheComponents (partial prerendering) splits routes into a
  // static shell + dynamic streams. The static shell is served before
  // middleware runs on top-level navigations, which left /holocron
  // reachable anonymously under the sign-in flow — unauth'd users
  // saw an empty dashboard shell even though /api/broker/* is gated.
  // The dashboard is entirely live broker state, with no routes that
  // genuinely benefit from being partially prerendered, so turning
  // the feature off is the clean fix rather than fighting PPR's
  // cache ordering.
  // cacheComponents: true,
  // partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
