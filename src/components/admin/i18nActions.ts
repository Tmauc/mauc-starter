import type { Locale } from "../../i18n/types";
import type { AdminI18nRow } from "./i18nHelpers";

const CHUNK_SIZE = 4;

export async function saveI18nCellsApi(
  row: AdminI18nRow,
  locales: readonly Locale[],
): Promise<boolean> {
  const entries = locales
    .map((locale) => ({
      key: row.key,
      locale,
      value: row.values[locale]?.value ?? "",
    }))
    .filter((entry) => entry.value.length > 0);
  if (entries.length === 0) return true;
  const res = await fetch("/api/admin/i18n", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries }),
  });
  return res.ok;
}

export async function resetI18nCellApi(
  key: string,
  locale: Locale,
): Promise<{ readonly ok: boolean; readonly value?: string }> {
  const res = await fetch("/api/admin/i18n", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, locale }),
  });
  if (!res.ok) return { ok: false };
  const data = (await res.json()) as { readonly value?: string };
  return { ok: true, value: data.value ?? "" };
}

async function translateI18nChunkApi(
  entries: Readonly<Record<string, string>>,
  targetLocale: Locale,
): Promise<{
  readonly ok: boolean;
  readonly provider?: string;
  readonly translated?: Record<string, string>;
  readonly error?: string;
}> {
  const res = await fetch("/api/admin/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sourceLocale: "en", targetLocale, entries, persist: true }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { readonly error?: string };
    return { ok: false, error: err.error ?? "Translation failed." };
  }
  const data = (await res.json()) as {
    readonly provider: string;
    readonly translated: Record<string, string>;
  };
  return { ok: true, provider: data.provider, translated: data.translated };
}

export async function runChunkedTranslation(
  batch: readonly AdminI18nRow[],
  targetLocale: Locale,
  onProgress: (text: string) => void,
  onChunkDone: (translated: Readonly<Record<string, string>>) => void,
): Promise<
  | { readonly ok: true; readonly done: number; readonly provider: string }
  | { readonly ok: false; readonly error: string }
> {
  let done = 0;
  let provider = "";
  for (let i = 0; i < batch.length; i += CHUNK_SIZE) {
    const slice = batch.slice(i, i + CHUNK_SIZE);
    onProgress(
      `Translating ${done + 1}-${done + slice.length} / ${batch.length} to ${targetLocale.toUpperCase()}...`,
    );
    const entries = Object.fromEntries(slice.map((r) => [r.key, r.values.en?.value ?? ""]));
    const res = await translateI18nChunkApi(entries, targetLocale);
    if (!res.ok || !res.translated) {
      return { ok: false, error: res.error ?? "Translation failed." };
    }
    onChunkDone(res.translated);
    done += Object.keys(res.translated).length;
    provider = res.provider ?? "";
  }
  return { ok: true, done, provider };
}
