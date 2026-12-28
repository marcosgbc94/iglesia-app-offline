import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useI18nStore } from "@/i18n";
import {
  applySlideLineFormatting,
  buildBibleVerseSlides,
  buildSongSlideSequence,
  computeAutoFitFontSize,
  paginateLongText,
  wrapTextByMaxChars,
} from "@/lib/slides";
import type { BibleVerse, Song } from "@/types/models";

function makeBaseSong(overrides: Partial<Song> = {}): Song {
  return {
    uuid: "song-1",
    title: "Sublime Gracia",
    toneName: "G",
    isMix: false,
    isNote: false,
    isDraft: false,
    visible: true,
    editable: true,
    deletable: true,
    active: true,
    publicDomain: true,
    createdAt: "2026-01-01T00:00:00Z",
    modifiedAt: "2026-01-01T00:00:00Z",
    views: 5,
    version: 1,
    updatedAt: "2026-01-01T00:00:00Z",
    syncStatus: "synced",
    isFavorite: false,
    authors: [{ uuid: "a-1", name: "John Newton", active: true, songCount: 1, updatedAt: "2026-01-01T00:00:00Z" }],
    tags: [],
    localMedia: [],
    slides: [
      {
        uuid: "sl-1",
        songUuid: "song-1",
        sortOrder: 1,
        section: "Estrofa 1",
        text: "[G]Sublime gracia del Señor",
        chordText: "[G]Sublime gracia del Señor",
        hasChords: true,
      },
    ],
    ...overrides,
  };
}

describe("Slide sequence & pagination engine", () => {
  beforeEach(() => {
    useI18nStore.getState().setLocale("es");
  });

  afterEach(() => {
    useI18nStore.getState().setLocale("es");
    window.localStorage?.clear?.();
  });

  it("builds Cover + clean lyrics + FIN for normal songs", () => {
    const seq = buildSongSlideSequence(makeBaseSong(), "999888");
    expect(seq).toHaveLength(3);
    expect(seq[0].kind).toBe("cover");
    expect(seq[1].kind).toBe("lyric");
    expect(seq[1].text).toBe("Sublime gracia del Señor");
    expect(seq[1].footerCredits).toContain("CCLI Iglesia #999888");
    expect(seq[2].kind).toBe("end");
    expect(seq[2].text).toBe("FIN");
  });

  it("builds content-only slides with no Cover, FIN, or credits for Notes", () => {
    const seq = buildSongSlideSequence(makeBaseSong({ isNote: true }), "999888");
    expect(seq).toHaveLength(1);
    expect(seq[0].kind).toBe("note");
    expect(seq[0].footerCredits).toBeNull();
  });

  it("does not mark licenseRequired when a song only has authors (no copyright or CCLI)", () => {
    const seq = buildSongSlideSequence(
      makeBaseSong({
        publicDomain: false,
        copyright: null,
        ccliSong: null,
      }),
      null
    );
    expect(seq[1].footerCredits).toBe("John Newton");
    expect(seq[1].licenseRequired).toBe(false);
  });

  it("marks licenseRequired when a non-public-domain song has copyright or CCLI", () => {
    const withCopyright = buildSongSlideSequence(
      makeBaseSong({
        publicDomain: false,
        copyright: "© 2024 Iglesia",
        ccliSong: null,
      }),
      null
    );
    expect(withCopyright[1].licenseRequired).toBe(true);

    const withCcli = buildSongSlideSequence(
      makeBaseSong({
        publicDomain: false,
        copyright: null,
        ccliSong: "123456",
      }),
      null
    );
    expect(withCcli[1].licenseRequired).toBe(true);
  });

  it("preserves individual block title and tone in Mix songs", () => {
    const seq = buildSongSlideSequence(
      makeBaseSong({
        isMix: true,
        slides: [
          {
            uuid: "m1",
            songUuid: "song-1",
            sortOrder: 1,
            section: "Bloque 1",
            text: "Alabaré a Jehová",
            hasChords: false,
            mixTitle: "Alabaré",
            tone: "D",
          },
        ],
      })
    );
    expect(seq[1].title).toBe("Alabaré");
    expect(seq[1].tone).toBe("D");
  });

  it("auto-paginates long Bible verses into sub-slides respecting word boundaries", () => {
    const longVerse: BibleVerse = {
      id: 1,
      bibleCode: "RV1909",
      bookIndex: 17,
      bookName: "Ester",
      chapter: 8,
      verse: 9,
      text: "Entonces fueron llamados los escribanos del rey en el mes tercero, que es Siván, á veintitrés del mismo; y escribióse conforme á todo lo que mandó Mardocheo, á los Judíos, y á los sátrapas, y á los capitanes, y á los príncipes de las provincias que había desde la India hasta la Etiopía, ciento veintisiete provincias.",
    };
    const pages = buildBibleVerseSlides(longVerse, "Reina-Valera 1909", "auto_paginate", 64, "only.bible");
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].subPageIndex).toBe(1);
    expect(pages[0].subPageTotal).toBe(pages.length);

    const giantFontPages = buildBibleVerseSlides(longVerse, "Reina-Valera 1909", "auto_paginate", 140, "only.bible");
    expect(giantFontPages.length).toBeGreaterThanOrEqual(pages.length);
  });

  it("allows hiding footer credits on public-domain Bibles even when copyrightNotice text is present", () => {
    const verse: BibleVerse = {
      id: 10,
      bibleCode: "RV1909",
      bookIndex: 43,
      bookName: "Juan",
      chapter: 3,
      verse: 16,
      text: "Porque de tal manera amó Dios al mundo...",
    };

    const pdSlides = buildBibleVerseSlides(
      verse,
      "Reina-Valera 1909",
      "scroll_sync",
      46,
      "only.bible",
      "Dominio Público",
      true
    );
    expect(pdSlides[0].footerCredits).toContain("Dominio Público");
    expect(pdSlides[0].licenseRequired).toBe(false);

    const copyrightedSlides = buildBibleVerseSlides(
      verse,
      "NVI",
      "scroll_sync",
      46,
      "Biblica",
      "© Biblica",
      false
    );
    expect(copyrightedSlides[0].licenseRequired).toBe(true);
  });

  it("computes smaller auto-fit font sizes for longer lyrics", () => {
    const shortSize = computeAutoFitFontSize("Aleluya", 1280, 720, 20, 80);
    const longText = Array(10).fill("Esta es una línea larga de estrofa congregacional").join("\n");
    const longSize = computeAutoFitFontSize(longText, 1280, 720, 20, 80);
    expect(shortSize).toBeGreaterThan(longSize);
  });

  it("never splits words mid-word when paginating", () => {
    const pages = paginateLongText("PalabraUno PalabraDos PalabraTres PalabraCuatro PalabraCinco", 42);
    for (const p of pages) {
      expect(p.length).toBeGreaterThan(0);
    }
    expect(pages.join(" ")).toBe("PalabraUno PalabraDos PalabraTres PalabraCuatro PalabraCinco");
  });

  it("wraps long lines at maxChars strictly on word boundaries", () => {
    const line = "Porque de tal manera amó Dios al mundo entero hoy";
    const wrapped = wrapTextByMaxChars(line, 30);
    const lines = wrapped.split("\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(30);
    }
    // Every original word must be intact in exact order
    expect(lines.join(" ")).toBe(line);
  });

  it("splits slides exceeding maxLines into balanced sub-slides without breaking words", () => {
    const longSlideSong = makeBaseSong({
      slides: [
        {
          uuid: "sl-long",
          songUuid: "song-1",
          sortOrder: 1,
          section: "Estrofa 1",
          text: [
            "Línea uno de la canción de adoración",
            "Línea dos de la canción de adoración",
            "Línea tres de la canción de adoración",
            "Línea cuatro de la canción de adoración",
            "Línea cinco de la canción de adoración",
            "Línea seis de la canción de adoración",
          ].join("\n"),
          hasChords: false,
        },
      ],
    });

    const base = buildSongSlideSequence(longSlideSong);
    const formatted = applySlideLineFormatting(base, {
      enforceMaxCharsPerLine: true,
      maxCharsPerLine: 30,
      splitLongSlides: true,
      maxLinesPerSlide: 5,
    });

    // Cover + multiple lyric parts + FIN
    expect(formatted[0].kind).toBe("cover");
    expect(formatted[formatted.length - 1].kind).toBe("end");
    const lyricParts = formatted.filter((s) => s.kind === "lyric");
    expect(lyricParts.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < lyricParts.length; i++) {
      expect(lyricParts[i].subPageIndex).toBe(i + 1);
      expect(lyricParts[i].subPageTotal).toBe(lyricParts.length);
      const partLines = lyricParts[i].text.split("\n");
      expect(partLines.length).toBeLessThanOrEqual(5);
      for (const l of partLines) {
        expect(l.length).toBeLessThanOrEqual(30);
      }
    }
  });

  it("splits long single-paragraph Bible verses when splitLongSlides is enabled even without hard line breaks", () => {
    const longVerse: BibleVerse = {
      id: 2,
      bibleCode: "RV1909",
      bookIndex: 17,
      bookName: "Ester",
      chapter: 8,
      verse: 9,
      text: "Entonces fueron llamados los escribanos del rey en el mes tercero, que es Siván, á veintitrés del mismo; y escribióse conforme á todo lo que mandó Mardocheo, á los Judíos, y á los sátrapas, y á los capitanes, y á los príncipes de las provincias que había desde la India hasta la Etiopía, ciento veintisiete provincias.",
    };
    const base = buildBibleVerseSlides(longVerse, "Reina-Valera 1909", "scroll_sync", 46);
    expect(base).toHaveLength(1);

    const splitOnly = applySlideLineFormatting(base, {
      enforceMaxCharsPerLine: false,
      maxCharsPerLine: 30,
      splitLongSlides: true,
      maxLinesPerSlide: 5,
    });
    expect(splitOnly.length).toBeGreaterThanOrEqual(2);
    expect(splitOnly[0].subPageIndex).toBe(1);
    expect(splitOnly[0].subPageTotal).toBe(splitOnly.length);
    // All words preserved in exact order with no word broken
    expect(splitOnly.map((s) => s.text).join(" ")).toBe(longVerse.text);
  });

  it("localizes cover key, footer credits, and end marker in en and es", () => {
    const song = makeBaseSong({ publicDomain: true, ccliSong: "12345", toneName: "G" });

    useI18nStore.getState().setLocale("en");
    const enSeq = buildSongSlideSequence(song, "999888");
    expect(enSeq[0].subtitle).toContain("Key: G");
    expect(enSeq[1].footerCredits).toContain("Public Domain");
    expect(enSeq[1].footerCredits).toContain("Song CCLI #12345");
    expect(enSeq[1].footerCredits).toContain("Church CCLI #999888");
    expect(enSeq[2].kind).toBe("end");
    expect(enSeq[2].text).toBe("END");
    expect(enSeq[2].section).toBe("END");

    useI18nStore.getState().setLocale("es");
    const esSeq = buildSongSlideSequence(song, "999888");
    expect(esSeq[0].subtitle).toContain("Tono: G");
    expect(esSeq[1].footerCredits).toContain("Dominio Público");
    expect(esSeq[1].footerCredits).toContain("CCLI Canción #12345");
    expect(esSeq[1].footerCredits).toContain("CCLI Iglesia #999888");
    expect(esSeq[2].kind).toBe("end");
    expect(esSeq[2].text).toBe("FIN");
    expect(esSeq[2].section).toBe("FIN");
  });
});
