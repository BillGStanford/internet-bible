// Client-side and pre-flight validation. The database function submit_verse() is
// the authority; this mirrors it so the UI can give instant feedback.

export const DEFAULT_MAX_LENGTH = 500;

export function normalizeVerseText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}

export function foldVerseText(input: string): string {
  return normalizeVerseText(input)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type ValidationResult =
  | { ok: true; text: string }
  | { ok: false; error: "empty" | "too_long"; max?: number };

export function validateVerse(input: unknown, max = DEFAULT_MAX_LENGTH): ValidationResult {
  if (typeof input !== "string") return { ok: false, error: "empty" };
  const text = normalizeVerseText(input);
  if (text.length === 0) return { ok: false, error: "empty" };
  if ([...text].length > max) return { ok: false, error: "too_long", max };
  return { ok: true, text };
}

export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(key);
}
