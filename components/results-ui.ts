/** Shared look and number formats of the results, CRM and ads screens. */

export const inputClass =
  "rounded border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent/40 disabled:opacity-60";
export const primaryButtonClass =
  "rounded bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50";
export const quietButtonClass =
  "rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-hover hover:text-foreground disabled:opacity-50";

export function money(value: number | null | undefined, currency: string, locale: string, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  return value.toLocaleString(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

export function percent(value: number | null | undefined, locale: string, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  return value.toLocaleString(locale, { style: "percent", maximumFractionDigits: digits });
}

export function count(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined) return "–";
  return value.toLocaleString(locale);
}

/** Copy text and say so for two seconds. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
