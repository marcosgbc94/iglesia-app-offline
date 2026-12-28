import { describe, expect, it } from "vitest";
import {
  _setBuiltinBackgroundsBaseDirForTests,
  ALL_STYLE_PROFILE_ENTRIES,
  applyModuleStyleToPreferences,
  buildExportedStylesBundle,
  computeBuiltinBackgroundsDir,
  parseAndApplyImportedStylesBundle,
  resetModuleStyleInPreferences,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  resolveSlideProgressBarColors,
  stripWindowsExtendedPrefix,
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

  it("isolates module × visor profiles and resets only the targeted visor", () => {
    let prefs = applyModuleStyleToPreferences(BASE_PREFS, "hymnal", "projector", {
      backgroundColor: "#123456",
      fontSize: 70,
    });
    prefs = applyModuleStyleToPreferences(prefs, "hymnal", "internal", {
      backgroundColor: "#654321",
      fontSize: 44,
    });
    prefs = applyModuleStyleToPreferences(prefs, "bible", "projector", {
      backgroundColor: "#111122",
      fontSize: 50,
    });

    // Reset ONLY hymnal internal; hymnal projector and bible projector must stay untouched
    const afterReset = resetModuleStyleInPreferences(prefs, "hymnal", "internal");
    expect(resolveModuleStyle(afterReset, "hymnal", "internal").backgroundColor).toBe("#090d16");
    expect(resolveModuleStyle(afterReset, "hymnal", "projector").backgroundColor).toBe("#123456");
    expect(resolveModuleStyle(afterReset, "hymnal", "projector").fontSize).toBe(70);
    expect(resolveModuleStyle(afterReset, "bible", "projector").backgroundColor).toBe("#111122");
  });

  it("prevents video paths from leaking into image mode and vice versa", () => {
    let prefs = applyModuleStyleToPreferences(BASE_PREFS, "screensaver", "projector", {
      backgroundType: "video",
      backgroundPath: "/backgrounds/aguas.mp4",
    });
    expect(resolveModuleStyle(prefs, "screensaver", "projector").backgroundPath).toBe(
      "/backgrounds/aguas.mp4"
    );

    // Switching to image without supplying a new image path must strip the .mp4 path
    prefs = applyModuleStyleToPreferences(prefs, "screensaver", "projector", {
      backgroundType: "image",
    });
    expect(resolveModuleStyle(prefs, "screensaver", "projector").backgroundPath).toBeNull();

    // And switching from image to video must strip .jpg paths
    prefs = applyModuleStyleToPreferences(prefs, "screensaver", "projector", {
      backgroundType: "image",
      backgroundPath: "/backgrounds/images/amanecer.jpg",
    });
    prefs = applyModuleStyleToPreferences(prefs, "screensaver", "projector", {
      backgroundType: "video",
    });
    expect(resolveModuleStyle(prefs, "screensaver", "projector").backgroundPath).toBeNull();
  });

  it("exports and imports screensaver permanent title/subtitle, lineHeight, widget bg, crossfade, and Mea Culpa", () => {
    const prefs = applyModuleStyleToPreferences(BASE_PREFS, "screensaver", "projector", {
      backgroundType: "video",
      backgroundPath: "/backgrounds/viento.mp4",
      backgroundVideoCrossfade: false,
      screensaverTextEnabled: true,
      screensaverTextHideOnCountdown: true,
      screensaverText: "Bienvenidos",
      screensaverTextFontFamily: "Mea Culpa",
      screensaverTextFontSize: 72,
      screensaverTextLineHeight: 1.45,
      screensaverTextGradientEnabled: true,
      screensaverTextGradientEndColor: "#f472b6",
      screensaverTextGradientAngle: 135,
      screensaverTextCurve: 42,
      screensaverTextRotation: -12,
      screensaverTextBgEnabled: true,
      screensaverTextPosX: 25,
      screensaverTextPosY: 30,
      screensaverSubtitleEnabled: true,
      screensaverSubtitle: "Culto 11:00 hrs",
      screensaverSubtitleFontFamily: "Lora",
      screensaverSubtitleFontSize: 34,
      screensaverSubtitleLineHeight: 1.6,
      screensaverSubtitleGradientEnabled: true,
      screensaverSubtitleGradientEndColor: "#38bdf8",
      screensaverSubtitleGradientAngle: 45,
      screensaverSubtitleCurve: -25,
      screensaverSubtitleBgEnabled: true,
      screensaverSubtitlePosX: 75,
      screensaverSubtitlePosY: 80,
      screensaverImageEnabled: true,
      screensaverImagePath: "/backgrounds/images/amanecer.jpg",
      screensaverImageSize: 30,
      screensaverImageOpacity: 85,
      screensaverImagePosX: 20,
      screensaverImagePosY: 22,
    });

    const bundle = buildExportedStylesBundle(prefs);
    const imported = parseAndApplyImportedStylesBundle(JSON.stringify(bundle), BASE_PREFS);
    const s = resolveModuleStyle(imported.nextPreferences, "screensaver", "projector");

    expect(s.backgroundPath).toBe("/backgrounds/viento.mp4");
    expect(s.backgroundVideoCrossfade).toBe(false);
    expect(s.screensaverTextEnabled).toBe(true);
    expect(s.screensaverTextHideOnCountdown).toBe(true);
    expect(s.screensaverText).toBe("Bienvenidos");
    expect(s.screensaverTextFontFamily).toBe("Mea Culpa");
    expect(s.screensaverTextFontSize).toBe(72);
    expect(s.screensaverTextLineHeight).toBe(1.45);
    expect(s.screensaverTextGradientEnabled).toBe(true);
    expect(s.screensaverTextGradientEndColor).toBe("#f472b6");
    expect(s.screensaverTextGradientAngle).toBe(135);
    expect(s.screensaverTextCurve).toBe(42);
    expect(s.screensaverTextRotation).toBe(-12);
    expect(s.screensaverTextBgEnabled).toBe(true);
    expect(s.screensaverTextPosX).toBe(25);
    expect(s.screensaverTextPosY).toBe(30);
    expect(s.screensaverSubtitleEnabled).toBe(true);
    expect(s.screensaverSubtitle).toBe("Culto 11:00 hrs");
    expect(s.screensaverSubtitleFontFamily).toBe("Lora");
    expect(s.screensaverSubtitleFontSize).toBe(34);
    expect(s.screensaverSubtitleLineHeight).toBe(1.6);
    expect(s.screensaverSubtitleGradientEnabled).toBe(true);
    expect(s.screensaverSubtitleGradientEndColor).toBe("#38bdf8");
    expect(s.screensaverSubtitleGradientAngle).toBe(45);
    expect(s.screensaverSubtitleCurve).toBe(-25);
    expect(s.screensaverSubtitleBgEnabled).toBe(true);
    expect(s.screensaverSubtitlePosX).toBe(75);
    expect(s.screensaverSubtitlePosY).toBe(80);
    expect(s.screensaverImageEnabled).toBe(true);
    expect(s.screensaverImagePath).toBe("/backgrounds/images/amanecer.jpg");
    expect(s.screensaverImageSize).toBe(30);
    expect(s.screensaverImageOpacity).toBe(85);
    expect(s.screensaverImagePosX).toBe(20);
    expect(s.screensaverImagePosY).toBe(22);
  });

  it("normalizes Windows extended resourceDir paths and nested background image paths", () => {
    expect(stripWindowsExtendedPrefix("\\\\?\\C:\\Program Files\\Himnario Desktop\\")).toBe(
      "C:\\Program Files\\Himnario Desktop\\"
    );
    expect(stripWindowsExtendedPrefix("\\\\?\\UNC\\server\\share\\Himnario")).toBe(
      "\\\\server\\share\\Himnario"
    );

    const base = computeBuiltinBackgroundsDir("\\\\?\\C:\\Program Files\\Himnario Desktop\\");
    expect(base).toBe("C:\\Program Files\\Himnario Desktop\\backgrounds");

    const win = globalThis as unknown as {
      window?: { __TAURI_INTERNALS__?: { convertFileSrc: (p: string) => string } };
    };
    const prevInternals = win.window?.__TAURI_INTERNALS__;
    if (win.window) {
      win.window.__TAURI_INTERNALS__ = {
        convertFileSrc: (filePath: string) => `http://asset.localhost/${encodeURIComponent(filePath)}`,
      };
    }

    _setBuiltinBackgroundsBaseDirForTests(base);
    try {
      const imgUrl = resolveMediaAssetUrl("/backgrounds/images/amanecer.jpg");
      expect(imgUrl).toBeTruthy();
      expect(decodeURIComponent(imgUrl!)).toContain(
        "C:\\Program Files\\Himnario Desktop\\backgrounds\\images\\amanecer.jpg"
      );
      expect(decodeURIComponent(imgUrl!)).not.toContain("images/amanecer.jpg");
      expect(decodeURIComponent(imgUrl!)).not.toContain("\\\\?\\");

      const spaceVideoUrl = resolveMediaAssetUrl("/backgrounds/noche esferica.mp4");
      expect(spaceVideoUrl).toBeTruthy();
      expect(decodeURIComponent(spaceVideoUrl!)).toContain(
        "C:\\Program Files\\Himnario Desktop\\backgrounds\\noche esferica.mp4"
      );
    } finally {
      _setBuiltinBackgroundsBaseDirForTests(null);
      if (win.window) {
        if (prevInternals === undefined) {
          delete win.window.__TAURI_INTERNALS__;
        } else {
          win.window.__TAURI_INTERNALS__ = prevInternals;
        }
      }
    }
  });

  it("picks black progress bar on light backgrounds and white progress bar on dark backgrounds", () => {
    const lightSolid = resolveSlideProgressBarColors({
      backgroundType: "solid",
      backgroundColor: "#f8fafc",
      gradientEndColor: "#e2e8f0",
      textColor: "#0f172a",
    });
    expect(lightSolid.isLightBackground).toBe(true);
    expect(lightSolid.fill).toContain("0, 0, 0");

    const darkSolid = resolveSlideProgressBarColors({
      backgroundType: "solid",
      backgroundColor: "#090d16",
      gradientEndColor: "#1e293b",
      textColor: "#ffffff",
    });
    expect(darkSolid.isLightBackground).toBe(false);
    expect(darkSolid.fill).toContain("255, 255, 255");

    const lightGrad = resolveSlideProgressBarColors({
      backgroundType: "gradient",
      backgroundColor: "#fef3c7",
      gradientEndColor: "#f59e0b",
      textColor: "#1c1917",
    });
    expect(lightGrad.isLightBackground).toBe(true);

    const darkGrad = resolveSlideProgressBarColors({
      backgroundType: "gradient",
      backgroundColor: "#0f172a",
      gradientEndColor: "#1e3a8a",
      textColor: "#ffffff",
    });
    expect(darkGrad.isLightBackground).toBe(false);

    const darkVideo = resolveSlideProgressBarColors({
      backgroundType: "video",
      backgroundColor: "#ffffff",
      gradientEndColor: "#ffffff",
      textColor: "#ffffff",
    });
    expect(darkVideo.isLightBackground).toBe(false);

    const lightImage = resolveSlideProgressBarColors({
      backgroundType: "image",
      backgroundColor: "#000000",
      gradientEndColor: "#000000",
      textColor: "#111827",
    });
    expect(lightImage.isLightBackground).toBe(true);
  });

  it("persists showSlideProgressBar across export and import", () => {
    const prefs = applyModuleStyleToPreferences(BASE_PREFS, "hymnal", "projector", {
      showSlideProgressBar: true,
    });
    const bundle = buildExportedStylesBundle(prefs);
    const imported = parseAndApplyImportedStylesBundle(JSON.stringify(bundle), BASE_PREFS);
    expect(resolveModuleStyle(imported.nextPreferences, "hymnal", "projector").showSlideProgressBar).toBe(true);
    expect(resolveModuleStyle(imported.nextPreferences, "bible", "projector").showSlideProgressBar).toBe(false);
  });
});
