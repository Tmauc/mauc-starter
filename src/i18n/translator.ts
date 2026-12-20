import en from "./locales/en.json";
import fr from "./locales/fr.json";
import type { Locale, MessageDict } from "./types";

const STATIC_DICTIONARIES: Record<Locale, MessageDict> = {
  en,
  fr,
};

export function getStaticMessages(locale: Locale): MessageDict {
  return STATIC_DICTIONARIES[locale];
}

export function getAllMessageKeys(): string[] {
  return Object.keys(en);
}

export function mergeMessageOverrides(
  locale: Locale,
  overrides: ReadonlyMap<string, string>,
): MessageDict {
  const base = STATIC_DICTIONARIES[locale];
  if (overrides.size === 0) return { ...base };
  const merged: MessageDict = { ...base };
  for (const [key, value] of overrides) {
    if (value.trim().length > 0) {
      merged[key] = value;
    }
  }
  return merged;
}

export function t(
  messages: MessageDict,
  key: string,
  params?: Readonly<Record<string, string | number>>,
): string {
  const fallbackMap: MessageDict = en;
  const template = messages[key] ?? fallbackMap[key] ?? key;
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const val = params[name];
    return val === undefined ? match : String(val);
  });
}

export function hashSourceText(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
