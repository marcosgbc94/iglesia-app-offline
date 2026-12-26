import { useCallback, useMemo } from "react";
import { create } from "zustand";
import esLocale from "@/i18n/locales/es.json";
import enLocale from "@/i18n/locales/en.json";

export interface LocaleMeta {
  code: string;
  name: string;
  nativeName: string;
  version?: number;
  isBuiltin?: boolean;
}

export type TranslationTree = {
  _meta: LocaleMeta;
  [section: string]: Record<string, string> | LocaleMeta;
};

type NestedKeys<T> = {
  [K in keyof T & string]: K extends "_meta"
    ? never
    : T[K] extends Record<string, string>
      ? `${K}.${keyof T[K] & string}`
      : never;
}[keyof T & string];

export type TranslationKey = NestedKeys<typeof esLocale>;

const CHURCH_DEFAULT_LOCALE_KEY = "himnario.church.defaultLocale";
const USER_LOCALE_PREFIX = "himnario.ui.locale.";
const CUSTOM_LOCALES_KEY = "himnario.i18n.customLocales";
export const MAX_CUSTOM_LOCALE_BYTES = 512 * 1024;

const BUILTIN_LOCALES: Record<string, TranslationTree> = {
  es: { ...esLocale, _meta: { ...esLocale._meta, isBuiltin: true } },
  en: { ...enLocale, _meta: { ...enLocale._meta, isBuiltin: true } },
};

function loadCustomLocales(): Record<string, TranslationTree> {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LOCALES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TranslationTree>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveCustomLocales(customs: Record<string, TranslationTree>): void {
  try {
    window.localStorage.setItem(CUSTOM_LOCALES_KEY, JSON.stringify(customs));
  } catch {
    // ignore storage errors
  }
}

export function detectSystemDefaultLocale(rawLang?: string | null): "es" | "en" {
  const candidate =
    rawLang ??
    (typeof navigator !== "undefined"
      ? navigator.languages?.[0] || navigator.language || ""
      : "");
  const normalized = candidate.trim().toLowerCase();
  if (!normalized) return "es";
  if (normalized === "es" || normalized.startsWith("es-") || normalized.startsWith("es_")) {
    return "es";
  }
  return "en";
}

export function getChurchDefaultLocale(): string {
  try {
    const saved = window.localStorage.getItem(CHURCH_DEFAULT_LOCALE_KEY);
    if (saved && saved.trim()) return saved.trim().toLowerCase();
  } catch {
    // ignore
  }
  return detectSystemDefaultLocale();
}

export function setChurchDefaultLocale(code: string): void {
  try {
    window.localStorage.setItem(CHURCH_DEFAULT_LOCALE_KEY, code);
  } catch {
    // ignore
  }
}

export function getSavedUserLocale(userUuid?: string | null): string {
  if (userUuid) {
    try {
      const saved = window.localStorage.getItem(`${USER_LOCALE_PREFIX}${userUuid}`);
      if (saved && saved.trim()) return saved.trim().toLowerCase();
    } catch {
      // ignore
    }
  }
  return getChurchDefaultLocale();
}

export function saveUserLocale(code: string, userUuid?: string | null): void {
  try {
    if (userUuid) {
      window.localStorage.setItem(`${USER_LOCALE_PREFIX}${userUuid}`, code);
    } else {
      window.localStorage.setItem(CHURCH_DEFAULT_LOCALE_KEY, code);
    }
  } catch {
    // ignore
  }
}

function applyHtmlLang(code: string): void {
  if (typeof document !== "undefined") {
    document.documentElement.lang = code;
  }
}

function lookupRaw(tree: TranslationTree | undefined, key: string): string | undefined {
  if (!tree) return undefined;
  const dot = key.indexOf(".");
  if (dot <= 0) return undefined;
  const section = key.slice(0, dot);
  const field = key.slice(dot + 1);
  const bucket = tree[section];
  if (bucket && typeof bucket === "object" && field in bucket) {
    const val = (bucket as Record<string, unknown>)[field];
    if (typeof val === "string" && val.trim().length > 0) return val;
  }
  return undefined;
}

export function formatTranslation(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k: string) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}

export function parseCustomLocaleJson(rawJson: string): {
  tree: TranslationTree;
  keyCount: number;
} {
  const byteLength =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(rawJson).length
      : rawJson.length;
  if (byteLength > MAX_CUSTOM_LOCALE_BYTES) {
    throw new Error(tCurrent("i18nErrors.fileTooLarge"));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error(tCurrent("i18nErrors.invalidJson"));
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(tCurrent("i18nErrors.invalidStructure"));
  }
  const obj = parsed as Record<string, unknown>;
  const meta = obj._meta as Record<string, unknown> | undefined;
  if (!meta || typeof meta !== "object") {
    throw new Error(tCurrent("i18nErrors.missingMeta"));
  }
  const code =
    typeof meta.code === "string"
      ? meta.code
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, "")
          .slice(0, 12)
      : "";
  const name = typeof meta.name === "string" ? meta.name.trim().slice(0, 40) : "";
  const nativeName =
    typeof meta.nativeName === "string" && meta.nativeName.trim()
      ? meta.nativeName.trim().slice(0, 40)
      : name;

  if (!code || !name) {
    throw new Error(tCurrent("i18nErrors.missingCodeOrName"));
  }
  if (code === "es" || code === "en") {
    throw new Error(tCurrent("i18nErrors.reservedCode", { code }));
  }

  const sanitized: TranslationTree = {
    _meta: { code, name, nativeName, version: 1, isBuiltin: false },
  };
  let keyCount = 0;

  for (const [section, sectionVal] of Object.entries(obj)) {
    if (section === "_meta") continue;
    if (!sectionVal || typeof sectionVal !== "object" || Array.isArray(sectionVal)) continue;
    const cleanBucket: Record<string, string> = {};
    for (const [field, text] of Object.entries(sectionVal as Record<string, unknown>)) {
      if (typeof text === "string" && text.trim()) {
        cleanBucket[field] = text.slice(0, 500);
        keyCount += 1;
      }
    }
    if (Object.keys(cleanBucket).length > 0) {
      sanitized[section] = cleanBucket;
    }
  }

  if (keyCount === 0) {
    throw new Error(tCurrent("i18nErrors.emptyTranslations"));
  }

  return { tree: sanitized, keyCount };
}

interface I18nState {
  locale: string;
  customLocales: Record<string, TranslationTree>;
  setLocale: (code: string, userUuid?: string | null) => void;
  setTemporaryLocale: (code: string) => void;
  syncLocaleForUser: (userUuid?: string | null) => void;
  importLocaleJson: (rawJson: string, userUuid?: string | null) => { meta: LocaleMeta; keyCount: number };
  removeCustomLocale: (code: string, userUuid?: string | null) => void;
  getTemplateJson: (code?: string) => string;
}

const initialLocale = getChurchDefaultLocale();
applyHtmlLang(initialLocale);

export const useI18nStore = create<I18nState>((set, get) => ({
  locale: initialLocale,
  customLocales: loadCustomLocales(),

  setLocale: (code, userUuid) => {
    const { customLocales } = get();
    const resolved = BUILTIN_LOCALES[code] || customLocales[code] ? code : "es";
    saveUserLocale(resolved, userUuid);
    applyHtmlLang(resolved);
    set({ locale: resolved });
  },

  setTemporaryLocale: (code) => {
    const { customLocales } = get();
    const resolved = BUILTIN_LOCALES[code] || customLocales[code] ? code : "es";
    applyHtmlLang(resolved);
    set({ locale: resolved });
  },

  syncLocaleForUser: (userUuid) => {
    const { customLocales } = get();
    const saved = getSavedUserLocale(userUuid);
    const resolved = BUILTIN_LOCALES[saved] || customLocales[saved] ? saved : "es";
    applyHtmlLang(resolved);
    set({ locale: resolved });
  },

  importLocaleJson: (rawJson, userUuid) => {
    const { tree, keyCount } = parseCustomLocaleJson(rawJson);
    const nextCustoms = {
      ...get().customLocales,
      [tree._meta.code]: tree,
    };
    saveCustomLocales(nextCustoms);
    saveUserLocale(tree._meta.code, userUuid);
    applyHtmlLang(tree._meta.code);
    set({ customLocales: nextCustoms, locale: tree._meta.code });
    return { meta: tree._meta, keyCount };
  },

  removeCustomLocale: (code, userUuid) => {
    const nextCustoms = { ...get().customLocales };
    delete nextCustoms[code];
    saveCustomLocales(nextCustoms);
    const nextLocale = get().locale === code ? "es" : get().locale;
    if (nextLocale !== get().locale) {
      saveUserLocale(nextLocale, userUuid);
      applyHtmlLang(nextLocale);
    }
    set({ customLocales: nextCustoms, locale: nextLocale });
  },

  getTemplateJson: (code = "es") => {
    const source = BUILTIN_LOCALES[code] ?? get().customLocales[code] ?? BUILTIN_LOCALES.es;
    return JSON.stringify(source, null, 2);
  },
}));

export function translate(
  locale: string,
  customLocales: Record<string, TranslationTree>,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const activeTree = BUILTIN_LOCALES[locale] ?? customLocales[locale];
  const raw =
    lookupRaw(activeTree, key) ??
    lookupRaw(BUILTIN_LOCALES.es, key) ??
    key;
  return formatTranslation(raw, params);
}

export function getCurrentLocale(): string {
  return useI18nStore.getState().locale;
}

export function toIntlLocale(locale?: string): string | undefined {
  if (!locale || !locale.trim()) return undefined;
  const candidate = locale.trim().replace(/_/g, "-");
  try {
    return Intl.getCanonicalLocales(candidate)[0];
  } catch {
    // ignore invalid full tag and check base subtag
  }
  const base = candidate.split("-")[0];
  try {
    if (/^[a-z]{2,3}$/i.test(base)) {
      return Intl.getCanonicalLocales(base)[0];
    }
  } catch {
    // ignore invalid base tag
  }
  return undefined;
}

export function tCurrent(
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const { locale, customLocales } = useI18nStore.getState();
  return translate(locale, customLocales, key, params);
}

export function getActiveCustomLocaleTree(): TranslationTree | null {
  const { locale, customLocales } = useI18nStore.getState();
  if (BUILTIN_LOCALES[locale]) return null;
  return customLocales[locale] ?? null;
}

export function setLocaleFromSync(
  code: string,
  customLocaleTree?: TranslationTree | null
): void {
  const normalized = code.trim().toLowerCase();
  const prevCustoms = useI18nStore.getState().customLocales;
  let nextCustoms = prevCustoms;

  if (
    customLocaleTree &&
    customLocaleTree._meta &&
    typeof customLocaleTree._meta.code === "string"
  ) {
    const treeCode = customLocaleTree._meta.code.trim().toLowerCase();
    if (treeCode && !BUILTIN_LOCALES[treeCode]) {
      nextCustoms = {
        ...prevCustoms,
        [treeCode]: customLocaleTree,
      };
    }
  }

  const resolved = BUILTIN_LOCALES[normalized] || nextCustoms[normalized] ? normalized : "es";
  applyHtmlLang(resolved);
  useI18nStore.setState({
    locale: resolved,
    ...(nextCustoms !== prevCustoms ? { customLocales: nextCustoms } : {}),
  });
}

export function useT() {
  const locale = useI18nStore((s) => s.locale);
  const customLocales = useI18nStore((s) => s.customLocales);
  const setLocale = useI18nStore((s) => s.setLocale);
  const setTemporaryLocale = useI18nStore((s) => s.setTemporaryLocale);
  const importLocaleJson = useI18nStore((s) => s.importLocaleJson);
  const removeCustomLocale = useI18nStore((s) => s.removeCustomLocale);
  const getTemplateJson = useI18nStore((s) => s.getTemplateJson);

  const availableLocales = useMemo<LocaleMeta[]>(
    () => [
      ...Object.values(BUILTIN_LOCALES).map((l) => l._meta),
      ...Object.values(customLocales).map((l) => l._meta),
    ],
    [customLocales]
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(locale, customLocales, key, params),
    [locale, customLocales]
  );

  return {
    t,
    locale,
    setLocale,
    setTemporaryLocale,
    availableLocales,
    importLocaleJson,
    removeCustomLocale,
    getTemplateJson,
  };
}
