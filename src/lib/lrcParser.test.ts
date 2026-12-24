import { describe, expect, it } from "vitest";
import {
  buildSlidesFromWebLyrics,
  detectSectionHeader,
  formatTrackDuration,
  parseLrcLines,
} from "./lrcParser";

describe("lrcParser", () => {
  it("parses LRC timestamps and ignores metadata tags", () => {
    const lrc = `
[ti:Renuévame]
[ar:Marcos Witt]
[00:10.50] Renuévame Señor Jesús
[00:15.00] Ya no quiero ser igual
[00:20.25] Renuévame Señor Jesús
    `;
    const parsed = parseLrcLines(lrc);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual({ timeSec: 10.5, text: "Renuévame Señor Jesús" });
    expect(parsed[1]).toEqual({ timeSec: 15, text: "Ya no quiero ser igual" });
    expect(parsed[2]).toEqual({ timeSec: 20.25, text: "Renuévame Señor Jesús" });
  });

  it("aligns plain lyrics stanzas with LRC timings to compute slide durations", () => {
    const plain = `Renuévame Señor Jesús
Ya no quiero ser igual

Porque todo lo que hay dentro de mí
Necesita ser cambiado Señor`;

    const synced = `[00:10.00] Renuévame Señor Jesús
[00:15.00] Ya no quiero ser igual
[00:24.00] Porque todo lo que hay dentro de mí
[00:30.00] Necesita ser cambiado Señor`;

    const slides = buildSlidesFromWebLyrics({
      plainLyrics: plain,
      syncedLyrics: synced,
      trackDurationSeconds: 40,
      applyTimings: true,
      maxCharsPerLine: 45,
    });

    expect(slides).toHaveLength(2);
    expect(slides[0].durationSeconds).toBe(14);
    expect(slides[1].durationSeconds).toBe(16);
    expect(slides[0].text).toContain("Renuévame Señor Jesús");
    expect(slides[1].text).toContain("Necesita ser cambiado Señor");
  });

  it("wraps long lines to maxCharsPerLine without cutting words", () => {
    const plain = "Porque todo lo que hay dentro de mi corazon necesita mas de ti";
    const slides = buildSlidesFromWebLyrics({
      plainLyrics: plain,
      applyTimings: false,
      maxCharsPerLine: 25,
      maxLinesPerSlide: 5,
    });

    expect(slides).toHaveLength(1);
    const lines = slides[0].text.split("\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(25);
    }
  });

  it("detects and encapsulates section titles like Coro and Bridge in brackets", () => {
    expect(detectSectionHeader("Coro:")).toBe("Coro");
    expect(detectSectionHeader("(Chorus)")).toBe("Coro");
    expect(detectSectionHeader("PUENTE")).toBe("Puente");
    expect(detectSectionHeader("Verse 1:")).toBe("Estrofa 1");
    expect(detectSectionHeader("Renuévame Señor Jesús")).toBeNull();

    const plain = `Coro:
Renuévame Señor Jesús
Ya no quiero ser igual`;

    const slides = buildSlidesFromWebLyrics({
      plainLyrics: plain,
      applyTimings: false,
      maxCharsPerLine: 40,
    });

    expect(slides).toHaveLength(1);
    expect(slides[0].section).toBe("Coro");
    expect(slides[0].text.split("\n")[0]).toBe("[Coro]");
  });

  it("omits slide timings when applyTimings is false", () => {
    const slides = buildSlidesFromWebLyrics({
      plainLyrics: "Línea 1\nLínea 2\n\nLínea 3\nLínea 4",
      syncedLyrics: "[00:05.00] Línea 1\n[00:15.00] Línea 3",
      trackDurationSeconds: 30,
      applyTimings: false,
    });

    expect(slides).toHaveLength(2);
    expect(slides[0].durationSeconds).toBeNull();
    expect(slides[1].durationSeconds).toBeNull();
  });

  it("formats track duration as m:ss", () => {
    expect(formatTrackDuration(225)).toBe("3:45");
    expect(formatTrackDuration(62)).toBe("1:02");
    expect(formatTrackDuration(null)).toBe("");
  });
});
