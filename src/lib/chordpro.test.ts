import { describe, expect, it } from "vitest";
import { parseChordProLine, stripChords, transposeChord, transposeChordPro } from "@/lib/chordpro";

describe("ChordPro parser & transposer", () => {
  it("transposes English chords and slash bass notes across -11..+11", () => {
    expect(transposeChord("C", 2)).toBe("D");
    expect(transposeChord("G/B", 2)).toBe("A/C#");
    expect(transposeChord("F#m7", -2)).toBe("Em7");
    expect(transposeChord("Bb", 1)).toBe("B");
    expect(transposeChord("C", 0)).toBe("C");
  });

  it("transposes Latin notation chords", () => {
    expect(transposeChord("Sol", 2)).toBe("La");
    expect(transposeChord("Dom7", 3)).toBe("Re#m7");
    expect(transposeChord("Sol/Si", 2)).toBe("La/Do#");
  });

  it("transposes inline ChordPro lyrics", () => {
    const res = transposeChordPro("[G]Sublime [C]gracia [D/F#]del Señor", 2);
    expect(res).toBe("[A]Sublime [D]gracia [E/G#]del Señor");
  });

  it("strictly strips all chords for External Projector display while preserving inline titles", () => {
    expect(stripChords("[G]Sublime [C/E]gracia [Sol]del Señor")).toBe("Sublime gracia del Señor");
    expect(stripChords("[CORO]\n[G]Santo [Em7]eres Tú\n[Puente 1]")).toBe(
      "[CORO]\nSanto eres Tú\n[Puente 1]"
    );
  });

  it("parses a ChordPro line into aligned chord/lyric segments", () => {
    const segs = parseChordProLine("[G]Santo [Em7]es el Señor", 2);
    expect(segs).toEqual([
      { chord: "A", lyric: "Santo " },
      { chord: "F#m7", lyric: "es el Señor" },
    ]);
  });
});
