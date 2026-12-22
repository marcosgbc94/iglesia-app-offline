import { describe, expect, it } from "vitest";
import { formatSongAsChordPro, formatSongAsPlainText } from "./songExporter";
import type { Song } from "@/types/models";

const SAMPLE_SONG: Song = {
  uuid: "s-1",
  code: "S0001",
  title: "Sublime Gracia",
  toneName: "G",
  isMix: false,
  isNote: false,
  isDraft: false,
  visible: true,
  editable: true,
  deletable: true,
  publicDomain: true,
  active: true,
  isFavorite: false,
  copyright: "Dominio Público",
  ccliSong: "22025",
  createdAt: "2026-01-01T00:00:00Z",
  modifiedAt: "2026-01-01T00:00:00Z",
  views: 0,
  version: 1,
  syncStatus: "local",
  updatedAt: "2026-01-01T00:00:00Z",
  authors: [
    {
      uuid: "a-1",
      name: "John Newton",
      active: true,
      songCount: 1,
      updatedAt: "2026-01-01T00:00:00Z",
    },
  ],
  tags: [],
  sources: [],
  localMedia: [],
  slides: [
    {
      uuid: "sl-1",
      songUuid: "s-1",
      sortOrder: 1,
      section: "Estrofa 1",
      text: "Sublime gracia del Señor",
      chordText: "[G]Sublime [C]gracia del Se[G]ñor",
      hasChords: true,
    },
  ],
};

describe("songExporter", () => {
  it("exports song in ChordPro format preserving directives and chords", () => {
    const out = formatSongAsChordPro(SAMPLE_SONG);
    expect(out).toContain("{title: Sublime Gracia}");
    expect(out).toContain("{artist: John Newton}");
    expect(out).toContain("{key: G}");
    expect(out).toContain("{comment: Estrofa 1}");
    expect(out).toContain("[G]Sublime [C]gracia del Se[G]ñor");
  });

  it("exports song in plain text format without chords", () => {
    const out = formatSongAsPlainText(SAMPLE_SONG);
    expect(out).toContain("Título: Sublime Gracia");
    expect(out).toContain("Estrofa 1:");
    expect(out).toContain("Sublime gracia del Señor");
    expect(out).not.toContain("[G]");
  });
});
