import { describe, expect, it } from "vitest";
import esLocale from "@/i18n/locales/es.json";
import enLocale from "@/i18n/locales/en.json";
import { MAX_CUSTOM_LOCALE_BYTES, useI18nStore } from "@/i18n";

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{([a-zA-Z0-9_]+)\}/g) ?? [];
  return Array.from(new Set(matches)).sort();
}

describe("Locale JSON structural parity (es.json <-> en.json)", () => {
  it("validates _meta fields on both built-in locales", () => {
    for (const [expectedCode, tree] of [
      ["es", esLocale],
      ["en", enLocale],
    ] as const) {
      expect(tree._meta).toBeDefined();
      expect(tree._meta.code).toBe(expectedCode);
      expect(typeof tree._meta.name).toBe("string");
      expect(tree._meta.name.trim().length).toBeGreaterThan(0);
      expect(typeof tree._meta.nativeName).toBe("string");
      expect(tree._meta.nativeName.trim().length).toBeGreaterThan(0);
      expect(typeof tree._meta.version).toBe("number");
      expect(tree._meta.version).toBeGreaterThanOrEqual(1);
    }
  });

  it("has identical top-level sections between es.json and en.json", () => {
    const esSections = Object.keys(esLocale).sort();
    const enSections = Object.keys(enLocale).sort();
    expect(enSections).toEqual(esSections);
  });

  it("has identical key sets, non-empty strings, and matching {var} placeholders in every section", () => {
    const esTree = esLocale as Record<string, Record<string, unknown>>;
    const enTree = enLocale as Record<string, Record<string, unknown>>;

    for (const section of Object.keys(esTree)) {
      if (section === "_meta") continue;

      const esBucket = esTree[section];
      const enBucket = enTree[section];
      expect(typeof esBucket).toBe("object");
      expect(typeof enBucket).toBe("object");
      expect(Array.isArray(esBucket)).toBe(false);
      expect(Array.isArray(enBucket)).toBe(false);

      const esKeys = Object.keys(esBucket).sort();
      const enKeys = Object.keys(enBucket).sort();
      expect(enKeys, `Key mismatch in section "${section}"`).toEqual(esKeys);

      for (const key of esKeys) {
        const esVal = esBucket[key];
        const enVal = enBucket[key];

        expect(typeof esVal, `es.${section}.${key} must be a string`).toBe("string");
        expect(typeof enVal, `en.${section}.${key} must be a string`).toBe("string");

        expect(
          (esVal as string).trim().length,
          `es.${section}.${key} must not be empty or whitespace`
        ).toBeGreaterThan(0);
        expect(
          (enVal as string).trim().length,
          `en.${section}.${key} must not be empty or whitespace`
        ).toBeGreaterThan(0);

        expect(
          extractPlaceholders(enVal as string),
          `Placeholder mismatch at "${section}.${key}"`
        ).toEqual(extractPlaceholders(esVal as string));
      }
    }
  });

  it("keeps exported locale templates within MAX_CUSTOM_LOCALE_BYTES", () => {
    for (const code of ["es", "en"] as const) {
      const json = useI18nStore.getState().getTemplateJson(code);
      const byteLength = new TextEncoder().encode(json).length;
      expect(byteLength).toBeGreaterThan(0);
      expect(byteLength).toBeLessThanOrEqual(MAX_CUSTOM_LOCALE_BYTES);
    }
  });
});
