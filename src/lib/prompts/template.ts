/**
 * Prompt templates use {{snake_case}} placeholders.
 *
 * Substitution is a single pass over the original template, so a value that itself
 * contains "{{other}}" is inserted literally and never expanded. Values are plain
 * text — templates are never evaluated as code or HTML.
 */
const PLACEHOLDER = /\{\{\s*([a-z][a-z0-9_]{0,39})\s*\}\}/g;
export const MAX_VARIABLE_LENGTH = 500;

export function extractVariables(template: string): string[] {
  const names = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER)) names.add(match[1]);
  return [...names];
}

export function fillTemplate(template: string, values: Record<string, string>): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const text = template.replace(PLACEHOLDER, (whole, name: string) => {
    const value = values[name]?.trim();
    if (!value) {
      missing.add(name);
      return whole;
    }
    return value.slice(0, MAX_VARIABLE_LENGTH);
  });
  return { text, missing: [...missing] };
}

export function humanizeVariable(name: string) {
  const words = name.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
