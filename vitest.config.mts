import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` is a Next.js guard that throws when imported
      // from client code. Tests run in a server-only context (vitest
      // `environment: "node"`), so stubbing it to an empty module
      // lets us import files that use it without the package being
      // installed as a direct dev dep.
      "server-only": fileURLToPath(
        new URL("./src/test-shims/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
