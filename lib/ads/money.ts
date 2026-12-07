/** Currencies Meta counts in whole units instead of cents. */
const WHOLE_UNITS = new Set(["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"]);

function factor(currency: string): number {
  return WHOLE_UNITS.has(currency.toUpperCase()) ? 1 : 100;
}

/** A budget as Meta sends it ("15000" cents) in the account's currency (150). */
export function fromMinor(value: string | number | null | undefined, currency: string): number | null {
  if (value === null || value === undefined || value === "" || value === "0") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number / factor(currency) : null;
}

/** A budget in the account's currency, as Meta expects it. */
export function toMinor(value: number, currency: string): string {
  return String(Math.round(value * factor(currency)));
}
