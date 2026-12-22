import { describe, expect, it } from "vitest";
import { parseSongFile } from "./songImporter";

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
});
