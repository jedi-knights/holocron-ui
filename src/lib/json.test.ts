import { describe, expect, it } from "vitest";
import { tryPrettyJson, unwrapNestedJsonStrings } from "./json";

describe("tryPrettyJson", () => {
  it("returns a 2-space-indented pretty print of a plain object", () => {
    expect(tryPrettyJson('{"a":1,"b":[2,3]}')).toBe(
      ['{', '  "a": 1,', '  "b": [', '    2,', '    3', '  ]', '}'].join("\n"),
    );
  });

  it("returns null for a non-JSON string so the caller falls back to raw", () => {
    expect(tryPrettyJson("not json at all")).toBeNull();
    expect(tryPrettyJson("")).toBeNull();
    expect(tryPrettyJson("{ unterminated")).toBeNull();
  });

  it("unwraps the schema-registry wire shape (JSON string inside JSON)", () => {
    // The Schema Registry stores the schema itself as a JSON document
    // serialized to a string under the `schema` field. The flat view
    // shows a wall of \" escapes; the detail view should show the
    // nested structure.
    const wire = JSON.stringify({
      id: 0,
      subject: "orders-value",
      version: 1,
      schema: JSON.stringify({
        type: "record",
        name: "Order",
        fields: [
          { name: "id", type: "string" },
          { name: "total", type: "double" },
        ],
      }),
    });
    const pretty = tryPrettyJson(wire);
    expect(pretty).toContain('"schema": {');
    expect(pretty).toContain('"type": "record"');
    expect(pretty).toContain('"name": "Order"');
    // No surviving escaped quotes from the nested payload.
    expect(pretty).not.toMatch(/\\"/);
  });

  it("leaves strings that merely contain braces alone", () => {
    // A URL or identifier with braces is not JSON; do not try to parse
    // and do not corrupt it.
    const wire = JSON.stringify({ url: "https://host/x{y}" });
    const pretty = tryPrettyJson(wire);
    expect(pretty).toContain('"url": "https://host/x{y}"');
  });
});

describe("unwrapNestedJsonStrings", () => {
  it("is idempotent", () => {
    const wire = JSON.parse(
      JSON.stringify({
        outer: JSON.stringify({ inner: JSON.stringify({ leaf: 1 }) }),
      }),
    );
    const once = unwrapNestedJsonStrings(wire);
    const twice = unwrapNestedJsonStrings(once);
    expect(twice).toEqual(once);
    expect(twice).toEqual({ outer: { inner: { leaf: 1 } } });
  });

  it("walks into arrays", () => {
    const wire = {
      items: [JSON.stringify({ a: 1 }), JSON.stringify({ b: 2 })],
    };
    expect(unwrapNestedJsonStrings(wire)).toEqual({
      items: [{ a: 1 }, { b: 2 }],
    });
  });

  it("preserves null and primitive leaves", () => {
    const wire = { a: null, b: 1, c: true, d: "hello" };
    expect(unwrapNestedJsonStrings(wire)).toEqual(wire);
  });

  it("treats a string that starts with { but does not parse as a string", () => {
    const wire = { note: "{not actually json" };
    expect(unwrapNestedJsonStrings(wire)).toEqual(wire);
  });
});
