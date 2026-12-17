import { describe, expect, it } from "vitest";
import {
  buildBibleVerseSlides,
  buildSongSlideSequence,
  computeAutoFitFontSize,
  paginateLongText,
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
});
