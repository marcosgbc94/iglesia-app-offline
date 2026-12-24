import { describe, expect, it } from "vitest";
import {
  ALL_STYLE_PROFILE_ENTRIES,
  applyModuleStyleToPreferences,
  buildExportedStylesBundle,
  parseAndApplyImportedStylesBundle,
  resolveModuleStyle,
} from "./visorStyles";
import type { ProjectorPreferences } from "@/types/models";

const BASE_PREFS: ProjectorPreferences = {
  userUuid: "u-1",
  isChurchDefault: false,
  uiTheme: "dark",
  backgroundColor: "#090d16",
  textColor: "#ffffff",
  accentColor: "#f59e0b",
  fontFamily: "Montserrat",
  songBaseFontSize: 52,
  bibleBaseFontSize: 44,
  bold: false,
  shadowEnabled: true,
  shadowColor: "#000000",
  strokeEnabled: false,
  strokeColor: "#000000",
  strokeWidth: 2,
  autoplaySeconds: 8,
  loopEnabled: false,
  showSlideCounter: true,
  showCredits: true,
  hymnalOverflowMode: "auto_fit",
  bibleOverflowMode: "auto_paginate",
  hymnalWordWrap: true,
  backgroundType: "solid",
  backgroundPath: null,
  backgroundOverlayColor: "#000000",
  backgroundOverlayOpacity: 0.35,
  backgroundBlur: 0,
  screensaverType: "solid",
  screensaverPath: null,
  autoLockMinutes: 0,
  liveBarStyle: "blue_glass",
  internalStyleJson: null,
  stageStyleJson: null,
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("visorStyles export/import JSON bundle", () => {
  it("exports all 10 module/visor profiles and re-imports them accurately", () => {
    const hymnalProj = {
      ...resolveModuleStyle(BASE_PREFS, "hymnal", "projector"),
      backgroundColor: "#112233",
      textColor: "#ffeeaa",
      fontSize: 64,
    };
    const bibleInternal = {
      ...resolveModuleStyle(BASE_PREFS, "bible", "internal"),
      backgroundColor: "#221144",
      accentColor: "#38bdf8",
    };

    let customized = applyModuleStyleToPreferences(BASE_PREFS, "hymnal", "projector", hymnalProj);
    customized = applyModuleStyleToPreferences(customized, "bible", "internal", bibleInternal);

    const bundle = buildExportedStylesBundle(customized, { slideTransition: "zoom" });
    expect(bundle.format).toBe("himnario-styles-bundle");
    expect(Object.keys(bundle.profiles)).toHaveLength(ALL_STYLE_PROFILE_ENTRIES.length);
    expect(bundle.slideTransition).toBe("zoom");

    const imported = parseAndApplyImportedStylesBundle(JSON.stringify(bundle), BASE_PREFS);
    expect(imported.importedProfileCount).toBe(10);
    expect(imported.slideTransition).toBe("zoom");

    const restoredHymnalProj = resolveModuleStyle(
      imported.nextPreferences,
      "hymnal",
      "projector"
    );
    const restoredBibleInternal = resolveModuleStyle(
      imported.nextPreferences,
      "bible",
      "internal"
    );
    expect(restoredHymnalProj.backgroundColor).toBe("#112233");
    expect(restoredHymnalProj.textColor).toBe("#ffeeaa");
    expect(restoredHymnalProj.fontSize).toBe(64);
    expect(restoredBibleInternal.backgroundColor).toBe("#221144");
    expect(restoredBibleInternal.accentColor).toBe("#38bdf8");
  });

  it("rejects invalid JSON or unrelated JSON formats", () => {
    expect(() => parseAndApplyImportedStylesBundle("{not-json", BASE_PREFS)).toThrow();
    expect(() =>
      parseAndApplyImportedStylesBundle(JSON.stringify({ format: "otro-archivo" }), BASE_PREFS)
    ).toThrow();
  });

  it("strips private local disk paths on export while keeping built-in backgrounds", () => {
    let prefs = applyModuleStyleToPreferences(BASE_PREFS, "hymnal", "projector", {
      ...resolveModuleStyle(BASE_PREFS, "hymnal", "projector"),
      backgroundType: "image",
      backgroundPath: "/Users/marcos/Pictures/privado.jpg",
    });
    prefs = applyModuleStyleToPreferences(prefs, "bible", "projector", {
      ...resolveModuleStyle(prefs, "bible", "projector"),
      backgroundType: "video",
      backgroundPath: "/backgrounds/nubes.mp4",
    });

    const bundle = buildExportedStylesBundle(prefs);
    expect(bundle.profiles.hymnal_projector.backgroundType).toBe("solid");
    expect(bundle.profiles.hymnal_projector.backgroundPath).toBeNull();
    expect(bundle.profiles.bible_projector.backgroundType).toBe("video");
    expect(bundle.profiles.bible_projector.backgroundPath).toBe("/backgrounds/nubes.mp4");
  });

  it("sanitizes malicious colors, out-of-range numbers, and external background URLs on import", () => {
    const malicious = JSON.stringify({
      format: "himnario-styles-bundle",
      version: 1,
      profiles: {
        hymnal_projector: {
          backgroundColor: "red; background-image: url(https://evil.test/x)",
          fontFamily: "Montserrat; } body { display: none; }",
          fontSize: 99999,
          backgroundBlur: 500,
          backgroundType: "image",
          backgroundPath: "https://evil.test/payload.png",
        },
      },
    });

    const imported = parseAndApplyImportedStylesBundle(malicious, BASE_PREFS);
    const style = resolveModuleStyle(imported.nextPreferences, "hymnal", "projector");
    expect(style.backgroundColor).toBe("#090d16");
    expect(style.fontFamily).toBe("Montserrat");
    expect(style.fontSize).toBe(160);
    expect(style.backgroundBlur).toBe(30);
    expect(style.backgroundType).toBe("solid");
    expect(style.backgroundPath).toBeNull();
  });
});
