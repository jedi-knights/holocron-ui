import { describe, expect, it } from "vitest";
import {
  byteLenOfB64,
  decodeB64,
  formatBytes,
  formatDuration,
  formatRetention,
  formatSegmentBytes,
  formatTimestampNanos,
  timeAgo,
} from "./format";

describe("decodeB64", () => {
  it("decodes UTF-8 text", () => {
    expect(decodeB64(btoa("hello"))).toEqual({ text: "hello", binary: false });
  });

  it("decodes multi-byte UTF-8 without flagging it binary", () => {
    const utf8 = Buffer.from("héllo ☃").toString("base64");
    expect(decodeB64(utf8)).toEqual({ text: "héllo ☃", binary: false });
  });

  it("renders non-UTF-8 bytes as hex rather than replacement characters", () => {
    const got = decodeB64(Buffer.from([0xff, 0x00, 0x7f]).toString("base64"));
    expect(got).toEqual({ text: "ff 00 7f", binary: true });
  });

  it("treats a null payload as empty, not as the string 'null'", () => {
    expect(decodeB64(null)).toEqual({ text: "", binary: false });
  });

  it("distinguishes an empty payload from an absent one", () => {
    expect(decodeB64("")).toEqual({ text: "", binary: false });
  });
});

describe("byteLenOfB64", () => {
  it.each([
    ["", 0],
    [btoa("a"), 1],
    [btoa("ab"), 2],
    [btoa("abc"), 3],
    [btoa("abcd"), 4],
    [btoa('{"order":1}'), 11],
  ])("sizes %s as %i bytes", (b64, want) => {
    expect(byteLenOfB64(b64)).toBe(want);
  });

  it("sizes a null payload as zero", () => {
    expect(byteLenOfB64(null)).toBe(0);
  });
});

describe("formatTimestampNanos", () => {
  it("reads record timestamps as nanoseconds, not milliseconds", () => {
    // Taken from a live broker: nanoseconds since the epoch. Read as
    // milliseconds this is the year 58000.
    expect(formatTimestampNanos(1796783859126077000)).toBe(
      "2026-12-09 02:37:39.126Z",
    );
  });

  it("shows a dash for an unset timestamp", () => {
    expect(formatTimestampNanos(0)).toBe("—");
  });
});

describe("formatRetention", () => {
  it("reports zero retention as unlimited, because the sweeper is gated on > 0", () => {
    expect(formatRetention(0)).toBe("unlimited");
    expect(formatRetention(-1)).toBe("unlimited");
  });

  it.each([
    [1_000, "1s"],
    [90_000, "1m"],
    [7_200_000, "2h"],
    [604_800_000, "7d"],
  ])("formats %i ms as %s", (ms, want) => {
    expect(formatRetention(ms)).toBe(want);
  });
});

describe("formatSegmentBytes", () => {
  it("reports zero as the broker default rather than as no space", () => {
    expect(formatSegmentBytes(0)).toBe("broker default");
  });

  it("formats a real cap", () => {
    expect(formatSegmentBytes(1024 * 1024)).toBe("1.0 MiB");
  });
});

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [512, "512 B"],
    [1024, "1.0 KiB"],
    [10 * 1024, "10 KiB"],
    [1024 ** 3, "1.0 GiB"],
  ])("formats %i as %s", (n, want) => {
    expect(formatBytes(n)).toBe(want);
  });
});

describe("formatDuration", () => {
  it("does not claim 'none' for a zero-length span", () => {
    expect(formatDuration(0)).toBe("0s");
  });
});

describe("timeAgo", () => {
  const now = Date.parse("2026-12-09T02:40:00.000Z");

  it("reads the broker's RFC 3339 activity timestamps", () => {
    expect(timeAgo("2026-12-09T02:38:00.000Z", now)).toBe("2m ago");
  });

  it("collapses sub-second gaps", () => {
    expect(timeAgo("2026-12-09T02:39:59.500Z", now)).toBe("just now");
  });

  it("never reports a future timestamp as negative", () => {
    expect(timeAgo("2026-12-09T02:41:00.000Z", now)).toBe("just now");
  });

  it("shows a dash for an unparseable timestamp", () => {
    expect(timeAgo("not a date", now)).toBe("—");
  });
});
