/** Decodes base64 to a display string, falling back to a hex dump. */
export function decodeB64(b64: string | null): {
  text: string;
  binary: boolean;
} {
  if (b64 === null) return { text: "", binary: false };
  let bytes: Uint8Array;
  try {
    const bin = atob(b64);
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return { text: b64, binary: true };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  // U+FFFD means the bytes were not valid UTF-8. Showing replacement
  // characters would misrepresent the payload, so show hex instead —
  // a message browser that silently mangles binary values is worse
  // than one that admits it.
  if (text.includes("�")) {
    return { text: hex(bytes), binary: true };
  }
  return { text, binary: false };
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
}

export function byteLenOfB64(b64: string | null): number {
  if (!b64) return 0;
  // Each 4 base64 chars encode 3 bytes, minus padding.
  const pad = (b64.match(/=+$/)?.[0].length ?? 0);
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return "0s";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

/** Short relative time, e.g. "3s ago". Absolute past only. */
export function timeAgo(iso: string, now = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "—";
  const diff = Math.max(0, now - then);
  if (diff < 1000) return "just now";
  return `${formatDuration(diff)} ago`;
}

/**
 * Formats a record timestamp.
 *
 * Record timestamps are unix **nanoseconds** (docs/data-model.md: "unix
 * nanoseconds; producer-supplied or broker-assigned"), not the
 * milliseconds a JS Date wants — dividing is not cosmetic, it is the
 * difference between 2026 and the year 58000.
 */
export function formatTimestampNanos(unixNanos: number): string {
  if (!unixNanos) return "—";
  return new Date(unixNanos / 1e6)
    .toISOString()
    .replace("T", " ");
}

/**
 * Retention of zero is unlimited, not immediate: the sweeper is gated
 * on `retention > 0`, so a zero-retention topic keeps everything.
 */
export function formatRetention(ms: number): string {
  return ms <= 0 ? "unlimited" : formatDuration(ms);
}

/** Zero segment size means the topic did not override the broker default. */
export function formatSegmentBytes(n: number): string {
  return n <= 0 ? "broker default" : formatBytes(n);
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}
