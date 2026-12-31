import { describe, expect, it } from "vitest";
import { buildSinglePageJpegPdf, POSTER_PRESETS } from "@/lib/schedulePosterPdf";

describe("buildSinglePageJpegPdf", () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

  it("generates a valid single-page PDF for A4, Letter, and Flyer (A5) paper sizes", () => {
    const a4 = buildSinglePageJpegPdf(fakeJpeg, 1240, 1754, "a4");
    const letter = buildSinglePageJpegPdf(fakeJpeg, 1275, 1650, "letter");
    const flyer = buildSinglePageJpegPdf(fakeJpeg, 874, 1240, "a5");

    const decode = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
    const a4Text = decode(a4);
    const letterText = decode(letter);
    const flyerText = decode(flyer);

    for (const txt of [a4Text, letterText, flyerText]) {
      expect(txt.startsWith("%PDF-1.4\n")).toBe(true);
      expect(txt.trimEnd().endsWith("%%EOF")).toBe(true);
      expect(txt).toContain("/Filter /DCTDecode");
    }

    expect(a4Text).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(letterText).toContain("/MediaBox [0 0 612.00 792.00]");
    expect(flyerText).toContain("/MediaBox [0 0 419.53 595.28]");
  });

  it("exposes non-empty poster presets with unique ids", () => {
    expect(POSTER_PRESETS.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(POSTER_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(POSTER_PRESETS.length);
  });
});
