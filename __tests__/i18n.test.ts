import { describe, expect, it } from "vitest";
import { createI18n, resolveLocale } from "../lib/i18n";
import es from "../lib/i18n/es.json";
import ptBR from "../lib/i18n/pt-BR.json";

describe("interface translations", () => {
  it("defaults to Brazilian Portuguese for absent or unsupported preferences", () => {
    // Russian and Chinese were removed: a saved choice of either falls back too.
    for (const value of [undefined, null, "", "fr", "zh-CN", "zh-TW", "ru", "../pt-BR", "pt", "pt-PT", "es-ES", "es-MX"]) {
      expect(resolveLocale(value)).toBe("pt-BR");
    }
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("pt-BR")).toBe("pt-BR");
    expect(resolveLocale("es")).toBe("es");
  });

  it("renders both interface languages from the same keys", () => {
    expect(createI18n("en").t("Campaigns")).toBe("Campaigns");
    expect(createI18n("pt-BR").t("Campaigns")).toBe("Campanhas");
  });

  it("allows sentence order to differ between languages", () => {
    const values = { count: 2 };
    expect(createI18n("en").t("{count} connected accounts", values)).toBe(
      "2 connected accounts",
    );
    expect(createI18n("pt-BR").t("{count} connected accounts", values)).toBe(
      ptBR["{count} connected accounts"].replace("{count}", "2"),
    );
  });

  it("preserves interpolation values verbatim, including user content and zero", () => {
    const { t } = createI18n("pt-BR");
    expect(t("Hello, {name}!", { name: "{count} <b>Alex</b> $&" })).toBe(
      "Olá, {count} <b>Alex</b> $&!",
    );
    expect(t("{count} campaigns", { count: 0 })).toBe(
      ptBR["{count} campaigns"].replace("{count}", "0"),
    );
  });

  it("translates display labels without changing stored codes or unknown values", () => {
    const codes = ["SENT", "OWNER", "active", "CUSTOM_STATUS"];
    expect(codes.map(createI18n("es").label)).toEqual([
      es["Sent"],
      es["Owner"],
      es["Active"],
      "CUSTOM_STATUS",
    ]);
    expect(codes).toEqual(["SENT", "OWNER", "active", "CUSTOM_STATUS"]);
    expect(createI18n("es").label("toString")).toBe("toString");
    expect(createI18n("es").label("__proto__")).toBe("__proto__");
  });

  it("has complete, plain-text translations with matching interpolation fields", () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const catalog of [ptBR, es]) {
      for (const [source, translation] of Object.entries(catalog)) {
        expect(translation.trim(), source).not.toBe("");
        expect(placeholders(translation), source).toEqual(placeholders(source));
        expect(source, source).not.toMatch(/&(?:[a-z]+|#\d+);/i);
      }
    }
  });

  it("renders Brazilian Portuguese with interpolation and display labels", () => {
    const { t, label } = createI18n("pt-BR");
    expect(t("Campaigns")).toBe("Campanhas");
    expect(t("Settings")).toBe("Configurações");
    expect(t("{count} connected accounts", { count: 2 })).toBe(
      ptBR["{count} connected accounts"].replace("{count}", "2"),
    );
    expect(t("{count} campaigns", { count: 0 })).toBe(
      ptBR["{count} campaigns"].replace("{count}", "0"),
    );
    expect(["SENT", "OWNER", "active", "CUSTOM_STATUS"].map(label)).toEqual([
      ptBR["Sent"],
      ptBR["Owner"],
      ptBR["Active"],
      "CUSTOM_STATUS",
    ]);
  });

  it("keeps the Spanish catalog on exactly the same keys", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(ptBR).sort());
  });

  it("renders Spanish with interpolation and display labels", () => {
    const { t, label } = createI18n("es");
    expect(t("Campaigns")).toBe("Campañas");
    expect(t("Settings")).toBe("Ajustes");
    expect(t("{count} campaigns", { count: 3 })).toBe("3 campañas");
    expect(["SENT", "OWNER", "active", "CUSTOM_STATUS"].map(label)).toEqual([
      es["Sent"],
      es["Owner"],
      es["Active"],
      "CUSTOM_STATUS",
    ]);
  });
});
