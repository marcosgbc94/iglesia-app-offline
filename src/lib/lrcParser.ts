import { wrapTextToMaxCharsLive, type EditableSlide } from "@/lib/slideEditorParser";

export interface LrcLine {
  timeSec: number;
  text: string;
}

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const META_TAG_REGEX = /^\[(ti|ar|al|au|length|by|offset|re|ve):/i;
const SECTION_HEADER_REGEX =
  /^\s*(?:\[|\()?\s*((?:estrofa|verso|coro|pre[\s-]?coro|puente|intro|introducci[oó]n|outro|final|fin|instrumental|tag|refr[aá]n|coda|interludio|chorus|pre[\s-]?chorus|verse|bridge)(?:\s*\d+[a-z]?)?)\s*(?:\]|\))?\s*:?\s*$/i;

function normalizeMatchLine(line: string): string {
  return line
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Detects standalone section titles (e.g. "Coro:", "CORO", "[Puente]", "(Chorus)", "Verse 1")
 * and returns a clean Spanish label, or null if the line is regular lyric text.
 */
export function detectSectionHeader(line: string): string | null {
  const m = line.match(SECTION_HEADER_REGEX);
  if (!m) return null;
  const raw = m[1].trim().replace(/\s+/g, " ");
  const lower = raw.toLowerCase();

  if (lower.startsWith("pre-chorus") || lower.startsWith("pre chorus")) {
    return raw.replace(/^pre[\s-]?chorus/i, "Pre-Coro");
  }
  if (lower.startsWith("chorus")) {
    return raw.replace(/^chorus/i, "Coro");
  }
  if (lower.startsWith("verse")) {
    return raw.replace(/^verse/i, "Estrofa");
  }
  if (lower.startsWith("bridge")) {
    return raw.replace(/^bridge/i, "Puente");
  }
  if (lower.startsWith("pre-coro") || lower.startsWith("pre coro")) {
    return raw.replace(/^pre[\s-]?coro/i, "Pre-Coro");
  }

  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

/**
 * Parses an LRC synced-lyrics string into chronologically sorted lines.
 */
export function parseLrcLines(lrc: string): LrcLine[] {
  const result: LrcLine[] = [];
  const rawLines = lrc.replace(/\r\n/g, "\n").split("\n");

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed || META_TAG_REGEX.test(trimmed)) continue;

    TIMESTAMP_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_REGEX.exec(trimmed)) !== null) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracRaw = match[3] || "0";
      const frac =
        fracRaw.length === 1
          ? parseInt(fracRaw, 10) / 10
          : fracRaw.length === 2
            ? parseInt(fracRaw, 10) / 100
            : parseInt(fracRaw, 10) / 1000;
      timestamps.push(minutes * 60 + seconds + frac);
    }

    if (timestamps.length === 0) continue;

    const text = trimmed.replace(TIMESTAMP_REGEX, "").trim();
    for (const timeSec of timestamps) {
      result.push({ timeSec, text });
    }
  }

  result.sort((a, b) => a.timeSec - b.timeSec);
  return result;
}

function clampDuration(rawSec: number): number {
  const clamped = Math.max(2, Math.min(60, rawSec));
  return Math.round(clamped * 10) / 10;
}

interface RawSlideBlock {
  section?: string;
  lines: string[];
  durationSeconds: number | null;
}

/**
 * Encapsulates detected section titles in `[Title]`, wraps lyric lines to `maxCharsPerLine`,
 * and splits overflowing blocks into sub-slides respecting `maxLinesPerSlide`.
 */
function finalizeSlides(
  blocks: RawSlideBlock[],
  maxLines: number,
  maxCharsPerLine?: number | null
): EditableSlide[] {
  const output: EditableSlide[] = [];
  let stanzaCounter = 1;

  for (const block of blocks) {
    let detectedSection = block.section ?? null;
    const processedLines: string[] = [];

    for (const rawLine of block.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const header = detectSectionHeader(trimmed);
      if (header) {
        if (!detectedSection) detectedSection = header;
        processedLines.push(`[${header}]`);
        continue;
      }

      if (maxCharsPerLine && maxCharsPerLine >= 8) {
        const wrapped = wrapTextToMaxCharsLive(trimmed, maxCharsPerLine)
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        processedLines.push(...wrapped);
      } else {
        processedLines.push(trimmed);
      }
    }

    if (processedLines.length === 0) continue;

    // Split into chunks respecting maxLines
    const chunks: string[][] = [];
    for (let i = 0; i < processedLines.length; i += maxLines) {
      chunks.push(processedLines.slice(i, i + maxLines));
    }

    const baseSection = detectedSection || `Estrofa ${stanzaCounter++}`;
    const perChunkDuration =
      block.durationSeconds !== null
        ? clampDuration(block.durationSeconds / chunks.length)
        : null;

    chunks.forEach((chunk, chunkIdx) => {
      output.push({
        tempId: crypto.randomUUID(),
        section: chunks.length > 1 && chunkIdx > 0 ? `${baseSection} (${chunkIdx + 1})` : baseSection,
        text: chunk.join("\n"),
        durationSeconds: perChunkDuration,
      });
    });
  }

  return output;
}

/**
 * Converts web lyrics (plain + optional synced LRC) into EditableSlide[] ready
 * for SongEditorWorkspace, wrapping lines to `maxCharsPerLine`, encapsulating
 * section titles with `[Title]`, and computing per-slide durations from LRC
 * timestamps when `applyTimings` is enabled.
 */
export function buildSlidesFromWebLyrics(options: {
  plainLyrics: string;
  syncedLyrics?: string | null;
  trackDurationSeconds?: number | null;
  applyTimings: boolean;
  maxLinesPerSlide?: number;
  maxCharsPerLine?: number;
}): EditableSlide[] {
  const maxLines = Math.max(2, Math.min(10, options.maxLinesPerSlide ?? 4));
  const maxChars = options.maxCharsPerLine ?? 30;
  const plainClean = options.plainLyrics.replace(/\r\n/g, "\n").trim();
  const lrcLines =
    options.applyTimings && options.syncedLyrics
      ? parseLrcLines(options.syncedLyrics)
      : [];

  // Build paragraph blocks from plainLyrics (preserving stanza breaks; if a stanza starts
  // with a standalone header block followed by lyrics, merge header into the stanza)
  const rawParagraphs = plainClean
    .split(/\n\s*\n+/)
    .map((block) =>
      block
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
    )
    .filter((lines) => lines.length > 0);

  const plainBlocks: string[][] = [];
  for (let i = 0; i < rawParagraphs.length; i++) {
    const para = rawParagraphs[i];
    if (para.length === 1 && detectSectionHeader(para[0]) && i + 1 < rawParagraphs.length) {
      plainBlocks.push([para[0], ...rawParagraphs[i + 1]]);
      i += 1;
    } else {
      plainBlocks.push(para);
    }
  }

  // Case A: We have synced LRC lines AND plain blocks -> align each block to its LRC start time
  if (lrcLines.length > 0) {
    const nonEmptyLrc = lrcLines.filter((l) => l.text.length > 0);

    if (plainBlocks.length > 1 && nonEmptyLrc.length > 0) {
      let cursor = 0;
      let matchedCount = 0;
      const aligned: { lines: string[]; startSec: number | null }[] = [];

      for (const block of plainBlocks) {
        const firstLyricLine =
          block.find((l) => !detectSectionHeader(l)) ?? block[0] ?? "";
        const firstNorm = normalizeMatchLine(firstLyricLine);
        let foundIdx = -1;
        if (firstNorm) {
          for (let j = cursor; j < Math.min(nonEmptyLrc.length, cursor + 16); j++) {
            const candidateNorm = normalizeMatchLine(nonEmptyLrc[j].text);
            if (
              candidateNorm === firstNorm ||
              (firstNorm.length >= 6 &&
                (candidateNorm.includes(firstNorm) || firstNorm.includes(candidateNorm)))
            ) {
              foundIdx = j;
              break;
            }
          }
        }
        if (foundIdx >= 0) {
          matchedCount += 1;
          aligned.push({ lines: block, startSec: nonEmptyLrc[foundIdx].timeSec });
          cursor = Math.min(nonEmptyLrc.length, foundIdx + Math.max(1, block.length - 1));
        } else {
          aligned.push({ lines: block, startSec: null });
        }
      }

      if (matchedCount >= Math.max(1, Math.floor(plainBlocks.length * 0.5))) {
        const rawBlocks: RawSlideBlock[] = aligned.map((item, idx) => {
          let durationSeconds: number | null = null;
          if (item.startSec !== null) {
            const nextWithTime = aligned.slice(idx + 1).find((n) => n.startSec !== null);
            if (nextWithTime && nextWithTime.startSec !== null) {
              const span = nextWithTime.startSec - item.startSec;
              const gapCount = aligned.indexOf(nextWithTime) - idx;
              durationSeconds = clampDuration(span / Math.max(1, gapCount));
            } else if (
              options.trackDurationSeconds &&
              options.trackDurationSeconds > item.startSec + 1
            ) {
              durationSeconds = clampDuration(options.trackDurationSeconds - item.startSec);
            } else {
              durationSeconds = 8;
            }
          }
          return {
            lines: item.lines,
            durationSeconds,
          };
        });
        const slides = finalizeSlides(rawBlocks, maxLines, maxChars);
        if (slides.length > 0) return slides;
      }
    }

    // Case B: Group LRC lines directly by empty separators, pauses (>5.5s), or maxLines
    const groups: LrcLine[][] = [];
    let current: LrcLine[] = [];

    for (let i = 0; i < lrcLines.length; i++) {
      const line = lrcLines[i];
      if (!line.text) {
        if (current.length > 0) {
          groups.push(current);
          current = [];
        }
        continue;
      }

      const prev = current[current.length - 1];
      const largePause = prev && line.timeSec - prev.timeSec > 5.5;
      if (largePause || current.length >= maxLines) {
        if (current.length > 0) groups.push(current);
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.length > 0) groups.push(current);

    if (groups.length > 0) {
      const rawBlocks: RawSlideBlock[] = groups.map((grp, idx) => {
        const startSec = grp[0].timeSec;
        const nextGrp = groups[idx + 1];
        let durationSeconds: number;
        if (nextGrp) {
          durationSeconds = clampDuration(nextGrp[0].timeSec - startSec);
        } else if (
          options.trackDurationSeconds &&
          options.trackDurationSeconds > startSec + 1
        ) {
          durationSeconds = clampDuration(options.trackDurationSeconds - startSec);
        } else {
          durationSeconds = 8;
        }
        return {
          lines: grp.map((l) => l.text),
          durationSeconds,
        };
      });
      const slides = finalizeSlides(rawBlocks, maxLines, maxChars);
      if (slides.length > 0) return slides;
    }
  }

  // Case C: Plain lyrics only (no timings)
  if (plainBlocks.length > 0) {
    const rawBlocks: RawSlideBlock[] = plainBlocks.map((lines) => ({
      lines,
      durationSeconds: null,
    }));
    const slides = finalizeSlides(rawBlocks, maxLines, maxChars);
    if (slides.length > 0) return slides;
  }

  return [
    {
      tempId: crypto.randomUUID(),
      section: "Estrofa 1",
      text: "",
      durationSeconds: null,
    },
  ];
}

export function formatTrackDuration(seconds?: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
