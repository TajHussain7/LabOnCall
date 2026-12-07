const PAKISTAN_MOBILE_REGEX = /^(?:\+92|0092|0)?(3\d{9})$/;

/**
 * Normalizes Pakistani mobile input (e.g. "0300 1234567", "+92 300-1234567", "00923001234567")
 * to canonical E.164 format "+923XXXXXXXXX" (BIZ-006). Returns null if invalid.
 */
export function normalizePkPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, '').trim();
  const match = PAKISTAN_MOBILE_REGEX.exec(cleaned);
  if (!match) return null;
  return `+92${match[1]}`;
}

export function isValidPkPhone(input: string): boolean {
  return normalizePkPhone(input) !== null;
}

/**
 * Formats "+923001234567" as "+92 300 1234567" per 04-Style-Guide §12.
 */
export function formatPkPhone(e164: string): string {
  const normalized = normalizePkPhone(e164);
  if (!normalized) return e164;
  return `+92 ${normalized.slice(3, 6)} ${normalized.slice(6)}`;
}
