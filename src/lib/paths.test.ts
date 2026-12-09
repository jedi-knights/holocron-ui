import { describe, expect, it } from "vitest";
import { isAllowedPath } from "./paths";

describe("isAllowedPath", () => {
  const allowed = [
    "health",
    "overview",
    "topics",
    "topics/orders",
    "topics/orders.placed",
    "topics/orders/partitions/0/records",
    "topics/orders/partitions/12/records",
    "groups",
    "groups/fulfillment",
    "lag",
    "clients",
  ];

  it.each(allowed)("allows %s", (path) => {
    expect(isAllowedPath(path)).toBe(true);
  });

  const rejected: [string, string][] = [
    ["", "empty path"],
    ["/health", "absolute path would escape the /api/v1 prefix"],
    ["topics/../../etc/passwd", "traversal"],
    ["topics/..", "bare traversal segment"],
    ["health/..%2fadmin", "encoded traversal still contains .."],
    ["admin/shutdown", "not an inspection route"],
    ["topics/orders/partitions/x/records", "partition must be numeric"],
    ["topics/orders/partitions/0/records/0", "deeper than the records route"],
    ["topics/orders/extra", "unknown subroute of a known prefix"],
    ["TOPICS", "patterns are case-sensitive"],
    ["topicsX", "anchored, so no prefix match"],
    ["healthz", "anchored, so no suffix match"],
  ];

  it.each(rejected)("rejects %s (%s)", (path) => {
    expect(isAllowedPath(path)).toBe(false);
  });

  it("rejects a traversal even when the rest matches an allowed pattern", () => {
    // The pattern `^topics/[^/]+$` would happily match "topics/.." on
    // its own; the traversal guard is what stops it.
    expect(/^topics\/[^/]+$/.test("topics/..")).toBe(true);
    expect(isAllowedPath("topics/..")).toBe(false);
  });
});
