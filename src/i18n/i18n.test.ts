import { afterEach, describe, expect, it, vi } from "vitest";
import esLocale from "@/i18n/locales/es.json";
import enLocale from "@/i18n/locales/en.json";
import {
  detectSystemDefaultLocale,
  getActiveCustomLocaleTree,
  getCurrentLocale,
  MAX_CUSTOM_LOCALE_BYTES,
  parseCustomLocaleJson,
  setLocaleFromSync,
  tCurrent,
  translate,
  useI18nStore,
  type TranslationTree,
} from "./index";

function installMemoryStorage(): { store: Map<string, string>; restore: () => void } {
  const store = new Map<string, string>();
  const originalDesc = Object.getOwnPropertyDescriptor(window, "localStorage");
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: mockStorage,
  });
  return {
    store,
    restore: () => {
      if (originalDesc) {
        Object.defineProperty(window, "localStorage", originalDesc);
      } else {
        delete (window as unknown as Record<string, unknown>).localStorage;
      }
    },
  };
}

describe("JSON i18n engine", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useI18nStore.setState({ customLocales: {} });
    useI18nStore.getState().setLocale("es");
    window.localStorage?.clear?.();
  });

  it("translates built-in Spanish and English keys with interpolation", () => {
    expect(translate("es", {}, "nav.hymnal")).toBe("Himnario");
    expect(translate("en", {}, "nav.hymnal")).toBe("Hymnal");
    expect(translate("en", {}, "settings.languageChangedDesc", { name: "English" })).toBe(
      "The interface is now displayed in English."
    );
  });

  it("parses custom language JSON packs and falls back to Spanish for missing keys", () => {
    const ptJson = JSON.stringify({
      _meta: { code: "pt", name: "Português", nativeName: "Português" },
      nav: { hymnal: "Hinário", bible: "Bíblia" },
    });
    const { tree, keyCount } = parseCustomLocaleJson(ptJson);
    expect(tree._meta.code).toBe("pt");
    expect(keyCount).toBe(2);

    const customs = { pt: tree };
    expect(translate("pt", customs, "nav.hymnal")).toBe("Hinário");
    // Missing key falls back cleanly to Spanish
    expect(translate("pt", customs, "nav.settings")).toBe("Configuración");
  });

  it("rejects reserved codes and malformed JSON", () => {
    expect(() => parseCustomLocaleJson("{invalid")).toThrow();
    expect(() =>
      parseCustomLocaleJson(JSON.stringify({ _meta: { code: "es", name: "Spanish" }, nav: { hymnal: "X" } }))
    ).toThrow();
  });

  it("updates tCurrent and getCurrentLocale when switching between es and en", () => {
    useI18nStore.getState().setLocale("en");
    expect(getCurrentLocale()).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(tCurrent("nav.hymnal")).toBe("Hymnal");
    expect(tCurrent("common.keyPrefix", { tone: "G" })).toBe("Key: G");

    useI18nStore.getState().setLocale("es");
    expect(getCurrentLocale()).toBe("es");
    expect(document.documentElement.lang).toBe("es");
    expect(tCurrent("nav.hymnal")).toBe("Himnario");
    expect(tCurrent("common.keyPrefix", { tone: "G" })).toBe("Tono: G");
  });

  it("syncs locale and customLocaleTree in memory via setLocaleFromSync without persisting to localStorage", () => {
    const { store, restore } = installMemoryStorage();
    try {
      const setItemSpy = vi.spyOn(window.localStorage, "setItem");

      setLocaleFromSync("en");
      expect(getCurrentLocale()).toBe("en");
      expect(document.documentElement.lang).toBe("en");
      expect(getActiveCustomLocaleTree()).toBeNull();
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(store.size).toBe(0);

      const ptTree: TranslationTree = {
        _meta: { code: "pt", name: "Português", nativeName: "Português", version: 1, isBuiltin: false },
        nav: { hymnal: "Hinário" },
      };
      setLocaleFromSync("pt", ptTree);
      expect(getCurrentLocale()).toBe("pt");
      expect(useI18nStore.getState().customLocales.pt).toEqual(ptTree);
      expect(getActiveCustomLocaleTree()).toEqual(ptTree);
      expect(tCurrent("nav.hymnal")).toBe("Hinário");
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(store.size).toBe(0);

      // Unknown locale without custom tree falls back safely to "es"
      setLocaleFromSync("zz");
      expect(getCurrentLocale()).toBe("es");
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(store.size).toBe(0);
    } finally {
      restore();
    }
  });

  it("throws localized error messages in parseCustomLocaleJson matching the active locale", () => {
    const oversized = "x".repeat(MAX_CUSTOM_LOCALE_BYTES + 10);
    const cases: Array<{ input: string; errorKey: keyof typeof esLocale.i18nErrors; params?: Record<string, string> }> = [
      { input: oversized, errorKey: "fileTooLarge" },
      { input: "{invalid", errorKey: "invalidJson" },
      { input: "[]", errorKey: "invalidStructure" },
      { input: JSON.stringify({ nav: { hymnal: "X" } }), errorKey: "missingMeta" },
      { input: JSON.stringify({ _meta: { code: "", name: "" } }), errorKey: "missingCodeOrName" },
      {
        input: JSON.stringify({ _meta: { code: "es", name: "Spanish" }, nav: { hymnal: "X" } }),
        errorKey: "reservedCode",
        params: { code: "es" },
      },
      {
        input: JSON.stringify({ _meta: { code: "pt", name: "Português" }, nav: {} }),
        errorKey: "emptyTranslations",
      },
    ];

    useI18nStore.getState().setLocale("en");
    for (const c of cases) {
      let expected = enLocale.i18nErrors[c.errorKey];
      if (c.params) {
        for (const [k, v] of Object.entries(c.params)) {
          expected = expected.replace(new RegExp(`\\{${k}\\}`, "g"), v);
        }
      }
      expect(() => parseCustomLocaleJson(c.input)).toThrow(expected);
    }

    useI18nStore.getState().setLocale("es");
    for (const c of cases) {
      let expected = esLocale.i18nErrors[c.errorKey];
      if (c.params) {
        for (const [k, v] of Object.entries(c.params)) {
          expected = expected.replace(new RegExp(`\\{${k}\\}`, "g"), v);
        }
      }
      expect(() => parseCustomLocaleJson(c.input)).toThrow(expected);
    }
  });

  it("detects system default locale: es for Spanish, en for English and any other language", () => {
    expect(detectSystemDefaultLocale("es")).toBe("es");
    expect(detectSystemDefaultLocale("es-CL")).toBe("es");
    expect(detectSystemDefaultLocale("es_MX")).toBe("es");
    expect(detectSystemDefaultLocale("en")).toBe("en");
    expect(detectSystemDefaultLocale("en-US")).toBe("en");
    expect(detectSystemDefaultLocale("pt-BR")).toBe("en");
    expect(detectSystemDefaultLocale("fr-FR")).toBe("en");
  });
});
