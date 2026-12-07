import esCatalog from "./es.json";
import ptBR from "./pt-BR.json";

export const LOCALE_COOKIE = "tessera-locale";
/** The name the cookie had before; still read so nobody loses their choice. */
export const LEGACY_LOCALE_COOKIE = "ergonreply-locale";
export type Locale = "en" | "pt-BR" | "es";
export type MessageKey = keyof typeof ptBR;

// Every catalog must translate exactly the same English keys. `satisfies` makes
// a missing key a compile error instead of an `undefined` at render time.
const es = esCatalog satisfies Record<MessageKey, string>;
const catalogs: Record<Exclude<Locale, "en">, Record<MessageKey, string>> = {
  "pt-BR": ptBR,
  es,
};

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "pt-BR" || value === "es";
}

// What a visitor sees before choosing a language in the switcher.
export const DEFAULT_LOCALE: Locale = "pt-BR";

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

type Placeholders<S extends string> =
  S extends `${string}{${infer Name}}${infer Rest}`
    ? Name | Placeholders<Rest>
    : never;
export type StaticMessageKey = {
  [K in MessageKey]: [Placeholders<K>] extends [never] ? K : never;
}[MessageKey];
type MessageArgs<K extends MessageKey> = [Placeholders<K>] extends [never]
  ? []
  : [values: Record<Placeholders<K>, string | number>];

// English is the source language. Only application-owned copy belongs here;
// campaign messages, account names and API values are never translation keys.
const labels: Record<string, StaticMessageKey> = {
  ALL: "All DMs",
  SENT: "Sent",
  FAILED: "Failed",
  PENDING: "Pending",
  SKIPPED_RATE_LIMIT: "Rate limited",
  SKIPPED_PLAN_LIMIT: "Plan limit",
  SKIPPED_DEDUP: "Dedup",
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
  all: "All campaigns",
  active: "Active",
  paused: "Paused",
  waiting: "Waiting",
  delayed: "Delayed",
  failed: "Failed",
  Mon: "Mon",
  Tue: "Tue",
  Wed: "Wed",
  Thu: "Thu",
  Fri: "Fri",
  Sat: "Sat",
  Sun: "Sun",
};

export function createI18n(locale: Locale) {
  function t<K extends MessageKey>(key: K, ...args: MessageArgs<K>): string {
    // A key missing from a catalog (or a server error code) shows as written.
    const message: string = (locale === "en" ? key : catalogs[locale][key]) ?? key;
    const values = args[0] as Record<string, string | number> | undefined;
    return message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      values?.[name] === undefined ? placeholder : String(values[name]),
    );
  }

  return {
    locale,
    t,
    label: (value: string) =>
      Object.hasOwn(labels, value) ? t(labels[value]) : value,
  };
}

export type I18n = ReturnType<typeof createI18n>;
