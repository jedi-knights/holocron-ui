import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Serve under a URL prefix when running behind a path-based gateway
  // (e.g. https://jk-api-gateway.fly.dev/holocron/). Set NEXT_BASE_PATH
  // (not NEXT_PUBLIC_*) at build time so Next.js rewrites every
  // emitted asset URL, API route, and link to include the prefix. An
  // unset value yields the historical root-mounted behavior for
  // local-dev and fly-proxy access.
  basePath: process.env.NEXT_BASE_PATH ?? "",
  // Emit a self-contained server bundle with only the node_modules it
  // actually reaches, so the container image does not have to carry a
  // full install. Without this the runtime stage would need the whole
  // dependency tree copied in.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
