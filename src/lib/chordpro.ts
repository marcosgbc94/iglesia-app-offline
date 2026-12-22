const ENGLISH_SCALE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const ENGLISH_FLATS: Record<string, string> = {
  Db: "C#",
  Eb: "D#",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
};

const LATIN_SCALE = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
const LATIN_TO_INDEX: Record<string, number> = {
  do: 0,
  "do#": 1,
  reb: 1,
  re: 2,
  "re#": 3,
  mib: 3,
  mi: 4,
  fa: 5,
  "fa#": 6,
  solb: 6,
  sol: 7,
  "sol#": 8,
  lab: 8,
  la: 9,
  "la#": 10,
  sib: 10,
  si: 11,
};

function transposeSingleNote(root: string, semitones: number): string {
  const shift = ((semitones % 12) + 12) % 12;
  if (shift === 0) return root;

  const latinKey = root.toLowerCase();
  if (latinKey in LATIN_TO_INDEX) {
    const idx = (LATIN_TO_INDEX[latinKey] + shift) % 12;
    return LATIN_SCALE[idx];
  }

  const normalizedEng = ENGLISH_FLATS[root] ?? root;
  const engIdx = ENGLISH_SCALE.indexOf(normalizedEng);
  if (engIdx !== -1) {
    return ENGLISH_SCALE[(engIdx + shift) % 12];
  }

  return root;
}

/**
 * Transposes a single chord token (supports English and Latin notation, qualities, and slash bass chords).
 * Example: transposeChord("G/B", 2) -> "A/C#", transposeChord("Solm7", 2) -> "Lam7".
 */
export function transposeChord(chord: string, semitones: number): string {
  const clamped = Math.max(-11, Math.min(11, Math.trunc(semitones)));
  if (clamped === 0) return chord;

  return chord
    .split("/")
    .map((part) => {
      const latinMatch = part.match(/^(Do|Re|Mi|Fa|Sol|La|Si)(#|b)?(.*)$/i);
      if (latinMatch) {
        const root = `${latinMatch[1]}${latinMatch[2] ?? ""}`;
        const suffix = latinMatch[3] ?? "";
        return `${transposeSingleNote(root, clamped)}${suffix}`;
      }
      const engMatch = part.match(/^([A-G])(#|b)?(.*)$/);
      if (engMatch) {
        const root = `${engMatch[1]}${engMatch[2] ?? ""}`;
        const suffix = engMatch[3] ?? "";
        return `${transposeSingleNote(root, clamped)}${suffix}`;
      }
      return part;
    })
    .join("/");
}

const ENGLISH_CHORD_RE =
  /^[A-G](#|b)?(?:(?:maj|min|dim|aug|sus|add|m|M)[0-9]*|[0-9]+)*(?:\/[A-G](#|b)?)?$/;
const LATIN_CHORD_RE =
  /^(?:Do|Re|Mi|Fa|Sol|La|Si)(?:#|b)?(?:(?:maj|min|dim|aug|sus|add|m|M)[0-9]*|[0-9]+)*(?:\/(?:Do|Re|Mi|Fa|Sol|La|Si)(?:#|b)?)?$/i;

/**
 * Returns true if `token` is a valid English or Latin musical chord (e.g. `G`, `C/E`, `F#m7`, `Solm7`),
 * and false for inline slide titles such as `CORO`, `PUENTE`, `ESTROFA 1`, etc.
 */
export function isChordToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return ENGLISH_CHORD_RE.test(trimmed) || LATIN_CHORD_RE.test(trimmed);
}

export function hasChordTokens(input: string): boolean {
  const regex = /\[([^\]]+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    if (isChordToken(match[1])) return true;
  }
  return false;
}

/**
 * Transposes all inline ChordPro chords `[...]` inside a text block by `semitones` (-11..+11).
 * Leaves non-chord bracketed slide titles (e.g. `[CORO]`) untouched.
 */
export function transposeChordPro(input: string, semitones: number): string {
  const clamped = Math.max(-11, Math.min(11, Math.trunc(semitones)));
  if (clamped === 0) return input;
  return input.replace(/\[([^\]]+)\]/g, (full, inner: string) => {
    if (!isChordToken(inner)) return full;
    return `[${transposeChord(inner.trim(), clamped)}]`;
  });
}

/**
 * Removes inline ChordPro musical chords `[...]` for External Projector rendering and auto-fit sizing,
 * while preserving inline slide titles like `[CORO]` or `[Puente]`.
 */
export function stripChords(input: string): string {
  return input
    .replace(/\[([^\]]+)\]/g, (full, inner: string) => (isChordToken(inner) ? "" : full))
    .replace(/[ \t]{2,}/g, " ");
}

export interface ChordSegment {
  chord: string | null;
  lyric: string;
}

/**
 * Parses a single ChordPro line into aligned `{ chord, lyric }` segments for Simple View and Stage Monitor.
 */
export function parseChordProLine(line: string, semitones = 0): ChordSegment[] {
  const transposed = semitones !== 0 ? transposeChordPro(line, semitones) : line;
  const regex = /\[([^\]]+)\]/g;
  const segments: ChordSegment[] = [];
  let lastIndex = 0;
  let currentChord: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(transposed)) !== null) {
    if (!isChordToken(match[1])) continue;
    const textBefore = transposed.slice(lastIndex, match.index);
    if (textBefore.length > 0 || currentChord !== null) {
      segments.push({ chord: currentChord, lyric: textBefore });
    }
    currentChord = match[1].trim();
    lastIndex = regex.lastIndex;
  }

  const trailing = transposed.slice(lastIndex);
  if (trailing.length > 0 || currentChord !== null) {
    segments.push({ chord: currentChord, lyric: trailing });
  }

  return segments.length > 0 ? segments : [{ chord: null, lyric: "" }];
}
