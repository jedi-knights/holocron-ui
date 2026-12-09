/**
 * Pretty-printers for record payloads.
 *
 * Broker records are opaque bytes. In practice the bytes a dashboard
 * operator actually looks at are almost always one of:
 *   - JSON (events, schema registry entries, config)
 *   - JSON whose string fields contain *more* JSON (the Schema
 *     Registry format is the canonical case: a record is
 *     `{"schema": "{\"type\":\"record\",…}"}` where the schema itself
 *     is a JSON document serialized to a string)
 *
 * Rendering the second case verbatim is a wall of `\"` escapes. These
 * helpers try to parse and, when it succeeds, recursively unwrap those
 * nested strings so the operator reads the structure the producer
 * actually encoded.
 */

/**
 * Pretty-print a string as JSON with nested-JSON-string unwrapping.
 * Returns null when the input is not valid JSON, so the caller can fall
 * back to the raw text.
 */
export function tryPrettyJson(text: string): string | null {
  try {
    return JSON.stringify(unwrapNestedJsonStrings(JSON.parse(text)), null, 2);
  } catch {
    return null;
  }
}

/**
 * Recursively replace string fields that look like JSON with the
 * parsed value.
 *
 * "Looks like JSON" is a strict shape test (starts with `{` or `[`,
 * ends with the matching bracket), so a URL or an identifier that
 * happens to contain braces is left alone. The function is pure and
 * stable; a schema-registry record walked twice yields the same tree.
 */
export function unwrapNestedJsonStrings(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(unwrapNestedJsonStrings);
  if (v !== null && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      out[k] = unwrapNestedJsonStrings(val);
    }
    return out;
  }
  if (typeof v === "string") {
    const trimmed = v.trim();
    const looksObject = trimmed.startsWith("{") && trimmed.endsWith("}");
    const looksArray = trimmed.startsWith("[") && trimmed.endsWith("]");
    if (looksObject || looksArray) {
      try {
        return unwrapNestedJsonStrings(JSON.parse(trimmed));
      } catch {
        return v;
      }
    }
  }
  return v;
}
