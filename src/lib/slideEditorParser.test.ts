import { describe, expect, it } from "vitest";
import {
  detectDoubleNewlineSplit,
  enforceMaxCharsOnEdit,
  getMaxLineLength,
  splitTextIntoSlides,
  wrapTextToMaxCharsLive,
} from "./slideEditorParser";

describe("slideEditorParser", () => {
  it("splits pasted multi-paragraph lyrics into slides and extracts section headers", () => {
    const pasted = `Estrofa 1:
Sublime gracia del Señor
que a un infeliz salvó

Coro:
Fui ciego mas hoy miro yo
perdido y Él me halló

[Puente]
Por siempre cantaré`;

    const slides = splitTextIntoSlides(pasted);
    expect(slides).toHaveLength(3);
    expect(slides[0].section).toBe("Estrofa 1");
    expect(slides[0].text).toBe("Sublime gracia del Señor\nque a un infeliz salvó");
    expect(slides[1].section).toBe("Coro");
    expect(slides[1].text).toBe("Fui ciego mas hoy miro yo\nperdido y Él me halló");
    expect(slides[2].section).toBe("Puente");
    expect(slides[2].text).toBe("Por siempre cantaré");
  });

  it("detects trailing double newline and creates a new blank slide inheriting mix metadata", () => {
    const split = detectDoubleNewlineSplit("Primera línea\nSegunda línea\n\n", {
      nextVerseNumber: 2,
      mixTitle: "Alabaré",
      tone: "G",
    });
    expect(split).not.toBeNull();
    expect(split?.before).toBe("Primera línea\nSegunda línea");
    expect(split?.afterSlides).toHaveLength(1);
    expect(split?.afterSlides[0].text).toBe("");
    expect(split?.afterSlides[0].mixTitle).toBe("Alabaré");
    expect(split?.afterSlides[0].tone).toBe("G");
  });

  it("splits large pasted text with double newlines into multiple slides immediately", () => {
    const split = detectDoubleNewlineSplit("Bloque 1\n\nBloque 2\n\nCoro:\nBloque 3", {
      nextVerseNumber: 2,
    });
    expect(split).not.toBeNull();
    expect(split?.before).toBe("Bloque 1");
    expect(split?.afterSlides).toHaveLength(2);
    expect(split?.afterSlides[0].text).toBe("Bloque 2");
    expect(split?.afterSlides[1].section).toBe("Coro");
    expect(split?.afterSlides[1].text).toBe("Bloque 3");
  });

  it("wraps lines at maxCharsPerLine on word boundaries without losing trailing spaces or cutting words", () => {
    expect(wrapTextToMaxCharsLive("Hola mundo ", 30)).toBe("Hola mundo ");
    expect(wrapTextToMaxCharsLive("En el principio creó Dios los c", 30)).toBe(
      "En el principio creó Dios los\nc"
    );
    expect(wrapTextToMaxCharsLive("Supercalifragilisticoespialidoso mundo", 15)).toBe(
      "Supercalifragilisticoespialidoso\nmundo"
    );
    expect(getMaxLineLength("Corto\nUna línea de veinte!")).toBe(20);
  });

  it("applies maxCharsPerLine when splitting pasted text into slides", () => {
    const split = detectDoubleNewlineSplit(
      "Esta primera línea excede ampliamente los veinte caracteres\n\nSegunda diapositiva también larga",
      { nextVerseNumber: 2, maxCharsPerLine: 20 }
    );
    expect(split).not.toBeNull();
    expect(getMaxLineLength(split!.before)).toBeLessThanOrEqual(20);
    expect(getMaxLineLength(split!.afterSlides[0].text)).toBeLessThanOrEqual(20);
  });

  it("blocks further typing on a line at maxCharsPerLine without spaces, while allowing Space, Enter, Backspace, and other lines", () => {
    const fullLine = "a".repeat(30);
    // Typing 31st char without spaces -> blocked
    expect(enforceMaxCharsOnEdit(fullLine, `${fullLine}b`, 30)).toEqual({
      text: fullLine,
      blocked: true,
    });
    // Pressing Space at char 30 -> wraps cleanly to next line
    expect(enforceMaxCharsOnEdit(fullLine, `${fullLine} `, 30)).toEqual({
      text: `${fullLine}\n`,
      blocked: false,
    });
    // Pressing Enter at char 30 -> allowed
    expect(enforceMaxCharsOnEdit(fullLine, `${fullLine}\n`, 30)).toEqual({
      text: `${fullLine}\n`,
      blocked: false,
    });
    // Backspace -> allowed
    expect(enforceMaxCharsOnEdit(fullLine, "a".repeat(29), 30)).toEqual({
      text: "a".repeat(29),
      blocked: false,
    });
    // Editing another shorter line when a legacy long line exists -> allowed
    const legacy = `${"x".repeat(38)}\nhola`;
    expect(enforceMaxCharsOnEdit(legacy, `${"x".repeat(38)}\nholas`, 30)).toEqual({
      text: `${"x".repeat(38)}\nholas`,
      blocked: false,
    });
    // Pasting a long unbreakable string -> hard-broken into chunks <= limit
    const pasted = enforceMaxCharsOnEdit("", "z".repeat(45), 30);
    expect(pasted.blocked).toBe(false);
    expect(getMaxLineLength(pasted.text)).toBeLessThanOrEqual(30);
  });
});
