import type { TranslationKey } from "@/i18n";
import type { ActiveNavTab } from "@/stores/useAppStore";
import type { StyleModule, VisorTarget } from "@/lib/visorStyles";

export type SettingsSectionKey =
  | "appearance"
  | "shortcuts"
  | "monitors"
  | "media"
  | "church"
  | "users"
  | "parameters"
  | "lyrics_apis"
  | "bibles"
  | "backups";

export type FaqNavigationTarget =
  | { type: "settings"; section: SettingsSectionKey }
  | { type: "styles"; module: StyleModule; visorTarget: VisorTarget }
  | { type: "tab"; tab: ActiveNavTab }
  | { type: "action"; action: "shortcuts_guide" | "lower_third" | "stage_message" | "countdown" };

export interface FaqCatalogEntry {
  id: string;
  scope: "settings" | "app";
  adminOnly?: boolean;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  keywordsKey: TranslationKey;
  target: FaqNavigationTarget;
}

export const SETTINGS_FAQ_CATALOG: FaqCatalogEntry[] = [
  // --- SETTINGS SCOPE (shown in BOTH Settings search and Global Command Palette) ---
  {
    id: "church_logo",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.churchLogoTitle",
    descKey: "faq.churchLogoDesc",
    keywordsKey: "faq.churchLogoKeywords",
    target: { type: "settings", section: "church" },
  },
  {
    id: "church_info",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.churchInfoTitle",
    descKey: "faq.churchInfoDesc",
    keywordsKey: "faq.churchInfoKeywords",
    target: { type: "settings", section: "church" },
  },
  {
    id: "church_common_password",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.churchPasswordTitle",
    descKey: "faq.churchPasswordDesc",
    keywordsKey: "faq.churchPasswordKeywords",
    target: { type: "settings", section: "church" },
  },
  {
    id: "appearance_theme",
    scope: "settings",
    titleKey: "faq.appearanceThemeTitle",
    descKey: "faq.appearanceThemeDesc",
    keywordsKey: "faq.appearanceThemeKeywords",
    target: { type: "settings", section: "appearance" },
  },
  {
    id: "appearance_livebar",
    scope: "settings",
    titleKey: "faq.appearanceLiveBarTitle",
    descKey: "faq.appearanceLiveBarDesc",
    keywordsKey: "faq.appearanceLiveBarKeywords",
    target: { type: "settings", section: "appearance" },
  },
  {
    id: "appearance_language",
    scope: "settings",
    titleKey: "faq.appearanceLangTitle",
    descKey: "faq.appearanceLangDesc",
    keywordsKey: "faq.appearanceLangKeywords",
    target: { type: "settings", section: "appearance" },
  },
  {
    id: "shortcuts_config",
    scope: "settings",
    titleKey: "faq.shortcutsConfigTitle",
    descKey: "faq.shortcutsConfigDesc",
    keywordsKey: "faq.shortcutsConfigKeywords",
    target: { type: "settings", section: "shortcuts" },
  },
  {
    id: "monitors_config",
    scope: "settings",
    titleKey: "faq.monitorsConfigTitle",
    descKey: "faq.monitorsConfigDesc",
    keywordsKey: "faq.monitorsConfigKeywords",
    target: { type: "settings", section: "monitors" },
  },
  {
    id: "media_library",
    scope: "settings",
    titleKey: "faq.mediaLibraryTitle",
    descKey: "faq.mediaLibraryDesc",
    keywordsKey: "faq.mediaLibraryKeywords",
    target: { type: "settings", section: "media" },
  },
  {
    id: "users_manage",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.usersManageTitle",
    descKey: "faq.usersManageDesc",
    keywordsKey: "faq.usersManageKeywords",
    target: { type: "settings", section: "users" },
  },
  {
    id: "parameters_lines",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.parametersLinesTitle",
    descKey: "faq.parametersLinesDesc",
    keywordsKey: "faq.parametersLinesKeywords",
    target: { type: "settings", section: "parameters" },
  },
  {
    id: "lyrics_apis",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.lyricsApisTitle",
    descKey: "faq.lyricsApisDesc",
    keywordsKey: "faq.lyricsApisKeywords",
    target: { type: "settings", section: "lyrics_apis" },
  },
  {
    id: "bibles_manage",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.biblesManageTitle",
    descKey: "faq.biblesManageDesc",
    keywordsKey: "faq.biblesManageKeywords",
    target: { type: "settings", section: "bibles" },
  },
  {
    id: "backups_export",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.backupsExportTitle",
    descKey: "faq.backupsExportDesc",
    keywordsKey: "faq.backupsExportKeywords",
    target: { type: "settings", section: "backups" },
  },
  {
    id: "backups_maintenance",
    scope: "settings",
    adminOnly: true,
    titleKey: "faq.backupsMaintenanceTitle",
    descKey: "faq.backupsMaintenanceDesc",
    keywordsKey: "faq.backupsMaintenanceKeywords",
    target: { type: "settings", section: "backups" },
  },

  // --- APP SCOPE (Global Command Palette quick help) ---
  {
    id: "styles_font_size",
    scope: "app",
    titleKey: "faq.stylesFontSizeTitle",
    descKey: "faq.stylesFontSizeDesc",
    keywordsKey: "faq.stylesFontSizeKeywords",
    target: { type: "styles", module: "hymnal", visorTarget: "projector" },
  },
  {
    id: "styles_bible",
    scope: "app",
    titleKey: "faq.stylesBibleTitle",
    descKey: "faq.stylesBibleDesc",
    keywordsKey: "faq.stylesBibleKeywords",
    target: { type: "styles", module: "bible", visorTarget: "projector" },
  },
  {
    id: "styles_screensaver",
    scope: "app",
    titleKey: "faq.stylesScreensaverTitle",
    descKey: "faq.stylesScreensaverDesc",
    keywordsKey: "faq.stylesScreensaverKeywords",
    target: { type: "styles", module: "screensaver", visorTarget: "projector" },
  },
  {
    id: "stats_ccli_pdf",
    scope: "app",
    titleKey: "faq.statsCcliPdfTitle",
    descKey: "faq.statsCcliPdfDesc",
    keywordsKey: "faq.statsCcliPdfKeywords",
    target: { type: "tab", tab: "stats" },
  },
  {
    id: "lower_third_push",
    scope: "app",
    titleKey: "faq.lowerThirdPushTitle",
    descKey: "faq.lowerThirdPushDesc",
    keywordsKey: "faq.lowerThirdPushKeywords",
    target: { type: "action", action: "lower_third" },
  },
  {
    id: "countdown_clock",
    scope: "app",
    titleKey: "faq.countdownClockTitle",
    descKey: "faq.countdownClockDesc",
    keywordsKey: "faq.countdownClockKeywords",
    target: { type: "action", action: "countdown" },
  },
  {
    id: "church_spaces",
    scope: "app",
    titleKey: "faq.churchSpacesTitle",
    descKey: "faq.churchSpacesDesc",
    keywordsKey: "faq.churchSpacesKeywords",
    target: { type: "tab", tab: "church" },
  },
  {
    id: "church_missions",
    scope: "app",
    titleKey: "faq.churchMissionsTitle",
    descKey: "faq.churchMissionsDesc",
    keywordsKey: "faq.churchMissionsKeywords",
    target: { type: "tab", tab: "church" },
  },
];

export function normalizeFaqQuery(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface MatchedFaqItem {
  entry: FaqCatalogEntry;
  title: string;
  description: string;
  score: number;
}

export function searchFaqCatalog(
  query: string,
  translate: (key: TranslationKey) => string,
  options: { isAdmin: boolean; scope: "settings" | "all"; limit?: number }
): MatchedFaqItem[] {
  const normalizedQuery = normalizeFaqQuery(query);
  if (!normalizedQuery) return [];
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const matches: MatchedFaqItem[] = [];
  for (const entry of SETTINGS_FAQ_CATALOG) {
    if (entry.adminOnly && !options.isAdmin) continue;
    if (options.scope === "settings" && entry.scope !== "settings") continue;

    const title = translate(entry.titleKey);
    const description = translate(entry.descKey);
    const keywords = translate(entry.keywordsKey);

    const normTitle = normalizeFaqQuery(title);
    const normDesc = normalizeFaqQuery(description);
    const normKeywords = normalizeFaqQuery(keywords);
    const haystack = `${normTitle} ${normDesc} ${normKeywords}`;

    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    let score = 0;
    if (normTitle.includes(normalizedQuery)) score += 100;
    for (const tok of tokens) {
      if (normTitle.includes(tok)) score += 20;
      else if (normKeywords.includes(tok)) score += 10;
      else score += 5;
    }

    matches.push({ entry, title, description, score });
  }

  matches.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return options.limit ? matches.slice(0, options.limit) : matches;
}
