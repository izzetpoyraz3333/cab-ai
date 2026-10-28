import { z } from "zod";

/**
 * Keywords Gemini's `responseJsonSchema` understands. Anything else is dropped so a
 * Zod refinement (e.g. maxLength) can't make the provider reject the request; Zod
 * still enforces the full schema when we parse the response.
 */
const ALLOWED_KEYS = new Set([
  "type",
  "properties",
  "required",
  "items",
  "enum",
  "description",
  "title",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "anyOf",
  "nullable",
  "format",
  "additionalProperties",
  "propertyOrdering",
]);

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function sanitize(node: JsonValue, insideProperties = false): JsonValue {
  if (Array.isArray(node)) return node.map((n) => sanitize(n));
  if (node === null || typeof node !== "object") return node;
  const out: Record<string, JsonValue> = {};
  for (const [key, value] of Object.entries(node)) {
    // Keys under `properties` are field names, not keywords — keep them all.
    if (insideProperties) {
      out[key] = sanitize(value);
    } else if (ALLOWED_KEYS.has(key)) {
      out[key] = sanitize(value, key === "properties");
    }
  }
  return out;
}

export function toProviderJsonSchema(schema: z.ZodType): Record<string, JsonValue> {
  const raw = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as Record<string, JsonValue>;
  return sanitize(raw) as Record<string, JsonValue>;
}

/**
 * Parse model text as JSON. Tolerates a ```json fence, which some models add even in
 * JSON mode. Returns undefined instead of throwing.
 */
export function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  try {
    return JSON.parse(fenced ? fenced[1] : trimmed);
  } catch {
    return undefined;
  }
}
