import { describe, expect, it } from "vitest";
import {
  findDuplicateSongGroups,
  parseSongFile,
  parseSongFilesContent,
} from "./songImporter";
import type { SongSummary } from "@/types/models";

describe("songImporter", () => {
  it("parses ChordPro files with metadata and slides", () => {
    const cho = `{title: Sublime Gracia}
{artist: John Newton}
{key: G}
{ccli: 22025}

Estrofa 1:
[G]Sublime [C]gracia del Se[G]ñor

{soc}
[G]Fui ciego mas hoy [D]miro yo
{eoc}`;
    const song = parseSongFile("sublime.cho", cho);
    expect(song.format).toBe("chordpro");
    expect(song.title).toBe("Sublime Gracia");
    expect(song.authors).toEqual(["John Newton"]);
    expect(song.toneName).toBe("G");
    expect(song.ccliSong).toBe("22025");
    expect(song.slides).toHaveLength(2);
    expect(song.slides[0].chordText).toContain("[G]");
    expect(song.slides[1].section).toBe("Coro");
  });

  it("parses OpenLyrics XML files", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song">
  <properties>
    <titles><title>Cuán Grande Es Él</title></titles>
    <authors><author>Carl Boberg</author></authors>
    <key>Bb</key>
  </properties>
  <lyrics>
    <verse name="v1"><lines>Señor mi Dios<br/>al contemplar los cielos</lines></verse>
    <verse name="c1"><lines>Mi corazón entona la canción</lines></verse>
  </lyrics>
</song>`;
    const song = parseSongFile("cuan-grande.xml", xml);
    expect(song.format).toBe("openlyrics");
    expect(song.title).toBe("Cuán Grande Es Él");
    expect(song.authors).toEqual(["Carl Boberg"]);
    expect(song.toneName).toBe("Bb");
    expect(song.slides).toHaveLength(2);
    expect(song.slides[0].section).toBe("Estrofa 1");
    expect(song.slides[1].section).toBe("Coro 1");
  });

  it("parses plain text files splitting slides by blank lines", () => {
    const txt = `Título: Santo Santo

Santo, santo, santo
Señor omnipotente

Coro:
Por siempre te alabaré`;
    const song = parseSongFile("santo.txt", txt);
    expect(song.format).toBe("txt");
    expect(song.title).toBe("Santo Santo");
    expect(song.slides).toHaveLength(2);
    expect(song.slides[1].section).toBe("Coro");
  });

  it("parses Holyrics JSON arrays and plain text metadata headers", () => {
    const holyricsJson = JSON.stringify([
      {
        title: "Grande Es Tu Fidelidad",
        artist: "Thomas Chisholm",
        tone: "D",
        lyrics: [
          { description: "Estrofa 1", text: "Oh Dios eterno tu misericordia" },
          { description: "Coro", text: "Tu fidelidad es grande" },
        ],
      },
    ]);
    const songs = parseSongFilesContent("holyrics-export.json", holyricsJson);
    expect(songs).toHaveLength(1);
    expect(songs[0].format).toBe("holyrics");
    expect(songs[0].title).toBe("Grande Es Tu Fidelidad");
    expect(songs[0].authors).toEqual(["Thomas Chisholm"]);
    expect(songs[0].toneName).toBe("D");
    expect(songs[0].slides).toHaveLength(2);

    const txtWithMeta = `Título: Tu Fidelidad
Autor: Marcos Witt
Tono: C

Tu fidelidad es grande`;
    const txtSongs = parseSongFilesContent("012 - tu_fidelidad.txt", txtWithMeta);
    expect(txtSongs[0].authors).toEqual(["Marcos Witt"]);
    expect(txtSongs[0].toneName).toBe("C");
  });

  it("detects exact and similar duplicate song groups while skipping linked versions", () => {
    const makeSong = (uuid: string, title: string, versionGroupUuid?: string | null): SongSummary => ({
      uuid,
      title,
      isMix: false,
      isNote: false,
      isDraft: false,
      visible: true,
      active: true,
      views: 0,
      isFavorite: false,
      versionGroupUuid: versionGroupUuid ?? null,
      authorsLabel: "",
      tags: [],
      updatedAt: "2026-01-01T00:00:00Z",
    });

    const groups = findDuplicateSongGroups([
      makeSong("1", "Cuán Grande Es Él"),
      makeSong("2", "¡Cuan grande es el!"),
      makeSong("3", "Sublime Gracia", "grp-1"),
      makeSong("4", "Sublime Gracia", "grp-1"),
      makeSong("5", "Unica Cancion"),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe("exact");
    expect(groups[0].songs.map((s) => s.uuid)).toEqual(["1", "2"]);
  });
});
