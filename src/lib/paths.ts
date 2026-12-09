/** Paths the UI is allowed to proxy, as anchored patterns.
 *
 * The proxy forwards a client-supplied path, so it is an allowlist, not
 * a passthrough: without one, a caller could reach any path on the
 * admin host — or, via a path like `../`, somewhere else entirely.
 * Every entry is read-only by construction; the inspection API exposes
 * no mutating route.
 *
 * Deliberately not in broker.ts: that module is `server-only`, and a
 * security control is worth being able to test on its own.
 */
const ALLOWED: RegExp[] = [
  /^health$/,
  /^overview$/,
  /^topics$/,
  /^topics\/[^/]+$/,
  /^topics\/[^/]+\/partitions\/\d+\/records$/,
  /^groups$/,
  /^groups\/[^/]+$/,
  /^lag$/,
  /^clients$/,
];

export function isAllowedPath(path: string): boolean {
  // Reject traversal before matching: "topics/../../x" would otherwise
  // satisfy the topics pattern while resolving elsewhere.
  if (path.includes("..") || path.startsWith("/")) return false;
  return ALLOWED.some((re) => re.test(path));
}
