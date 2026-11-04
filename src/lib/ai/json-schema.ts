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
  // Tuples (z.tuple) become `prefixItems` + `items: false`, which Gemini rejects with a 400.
  // Describe them as a plain array of the element type instead; min/maxItems keep the length
  // and Zod still checks every position when the answer is parsed.
  const prefix = (node as Record<string, JsonValue>).prefixItems;
  if (Array.isArray(prefix) && prefix.length > 0) {
    const same = prefix.every((p) => JSON.stringify(p) === JSON.stringify(prefix[0]));
    out.items = sanitize(same ? prefix[0] : { anyOf: prefix });
  }
  for (const [key, value] of Object.entries(node)) {
    if (!insideProperties && key === "items" && typeof value === "boolean") continue;
    // Keys under `properties` are field names, not keywords — keep them all.
    if (insideProperties) {
      out[key] = sanitize(value);
    } else if (ALLOWED_KEYS.has(key)) {
      out[key] = sanitize(value, key === "properties");
    }
  }
  return out;
}

const BOUND_KEYS = new Set(["minimum", "maximum", "minItems", "maxItems"]);

function dropBounds(node: JsonValue, insideProperties = false): JsonValue {
  if (Array.isArray(node)) return node.map((n) => dropBounds(n));
  if (node === null || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([k]) => insideProperties || !BOUND_KEYS.has(k))
      .map(([k, v]) => [k, dropBounds(v, !insideProperties && k === "properties")]),
  );
}

/**
 * `bounds: false` leaves out numeric ranges and array lengths. Gemini rejects schemas whose
 * combined constraints are too complex (400 INVALID_ARGUMENT) — e.g. the 3D scene, with dozens
 * of bounded vectors. The full schema is still enforced when the answer is validated.
 */
export function toProviderJsonSchema(schema: z.ZodType, { bounds = true }: { bounds?: boolean } = {}): Record<string, JsonValue> {
  const raw = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as Record<string, JsonValue>;
  const clean = sanitize(raw);
  return (bounds ? clean : dropBounds(clean)) as Record<string, JsonValue>;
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

type SchemaNode = {
  type?: string | string[];
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  maxLength?: number;
  minLength?: number;
  maxItems?: number;
};

/**
 * Bring a model answer inside the schema's size limits before validation: over-long
 * strings are cut at a word boundary, surplus array items dropped and blank items in
 * string lists removed. Missing fields, wrong types and too-few items still fail
 * validation — only harmless overflow is repaired, so one long hashtag can't discard an
 * otherwise complete result.
 */
export function fitToSchema(value: unknown, schema: z.ZodType): unknown {
  const root = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as SchemaNode;
  return fit(value, root);
}

function fit(value: unknown, node: SchemaNode | undefined): unknown {
  if (!node) return value;
  if (typeof value === "string" && node.maxLength !== undefined && value.length > node.maxLength) {
    const cut = value.slice(0, node.maxLength);
    const space = cut.lastIndexOf(" ");
    return (space > node.maxLength * 0.6 ? cut.slice(0, space) : cut).trimEnd();
  }
  if (Array.isArray(value)) {
    let items = value.map((v) => fit(v, node.items));
    if (node.items?.type === "string") items = items.filter((v) => typeof v !== "string" || v.trim().length > 0);
    return node.maxItems !== undefined ? items.slice(0, node.maxItems) : items;
  }
  if (value && typeof value === "object" && node.properties) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fit(v, node.properties![k])]));
  }
  return value;
}
