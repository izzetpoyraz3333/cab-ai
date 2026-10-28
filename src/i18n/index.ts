import type { Locale } from "./config";
import { en, type Dictionary } from "./dictionaries/en";
import { tr } from "./dictionaries/tr";

const dictionaries: Record<Locale, Dictionary> = { en, tr };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export type { Dictionary };
export { fmt } from "./format";

/**
 * Translate a validation message key produced by a Zod schema.
 * Keys look like "v.emailInvalid" or "v.max:120". Anything else is returned as-is.
 */
export function translateValidation(message: string | undefined, dict: Dictionary): string | undefined {
  if (!message?.startsWith("v.")) return message;
  const [key, arg] = message.slice(2).split(":");
  const template = (dict.validation as Record<string, string>)[key];
  if (!template) return dict.validation.invalid;
  return arg ? template.replace("{n}", arg) : template;
}

/** Look up a label in a dictionary map, falling back to the key itself. */
export function label(map: Record<string, string>, key: string): string {
  return map[key] ?? key;
}
