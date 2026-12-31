import { describe, expect, it } from "vitest";
import { tCurrent, useI18nStore } from "@/i18n";
import { searchFaqCatalog } from "./settingsFaqCatalog";

describe("settingsFaqCatalog", () => {
  it("finds church logo setting in Spanish when searching 'cambiar icono iglesia' or 'iglesia'", () => {
    useI18nStore.getState().setLocale("es");
    const results = searchFaqCatalog("cambiar icono iglesia", tCurrent, {
      isAdmin: true,
      scope: "all",
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].entry.id).toBe("church_logo");
    expect(results[0].entry.target).toEqual({ type: "settings", section: "church" });

    const broad = searchFaqCatalog("iglesia", tCurrent, {
      isAdmin: true,
      scope: "settings",
    });
    expect(broad.some((r) => r.entry.id === "church_logo")).toBe(true);
    expect(broad.some((r) => r.entry.id === "church_info")).toBe(true);
  });

  it("works in English and respects adminOnly & settings-only scope", () => {
    useI18nStore.getState().setLocale("en");
    const enAdmin = searchFaqCatalog("change church icon", tCurrent, {
      isAdmin: true,
      scope: "settings",
    });
    expect(enAdmin[0]?.entry.id).toBe("church_logo");

    const enViewer = searchFaqCatalog("change church icon", tCurrent, {
      isAdmin: false,
      scope: "settings",
    });
    expect(enViewer.some((r) => r.entry.adminOnly)).toBe(false);

    const fontInSettings = searchFaqCatalog("font size", tCurrent, {
      isAdmin: true,
      scope: "settings",
    });
    expect(fontInSettings.every((r) => r.entry.scope === "settings")).toBe(true);

    const fontInAll = searchFaqCatalog("font size", tCurrent, {
      isAdmin: true,
      scope: "all",
    });
    expect(fontInAll.some((r) => r.entry.id === "styles_font_size")).toBe(true);
  });

  it("finds maintenance, spaces, and missions entries in Spanish and English", () => {
    useI18nStore.getState().setLocale("es");
    expect(
      searchFaqCatalog("limpiar cache", tCurrent, { isAdmin: true, scope: "settings" }).some(
        (r) => r.entry.id === "backups_maintenance"
      )
    ).toBe(true);
    expect(
      searchFaqCatalog("espacios salas", tCurrent, { isAdmin: false, scope: "all" }).some(
        (r) => r.entry.id === "church_spaces"
      )
    ).toBe(true);
    expect(
      searchFaqCatalog("misiones totalizador", tCurrent, { isAdmin: false, scope: "all" }).some(
        (r) => r.entry.id === "church_missions"
      )
    ).toBe(true);

    useI18nStore.getState().setLocale("en");
    expect(
      searchFaqCatalog("orphan media", tCurrent, { isAdmin: true, scope: "settings" }).some(
        (r) => r.entry.id === "backups_maintenance"
      )
    ).toBe(true);
  });
});
