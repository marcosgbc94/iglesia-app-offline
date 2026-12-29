import type { BibleVerse, PresentationSlide, Song } from "@/types/models";
import { stripChords } from "@/lib/chordpro";
import { formatSongTitle } from "@/lib/utils";
import { tCurrent } from "@/i18n";

/**
 * Builds the canonical slide sequence for a song:
 * - Normal song: Cover slide + lyric slides + FIN slide
 * - Mix: Cover slide + lyric slides (each block may carry its own mixTitle & tone) + FIN slide
 * - Note: Content slides ONLY (no cover, no FIN, no footer credits)
 */
export function buildSongSlideSequence(song: Song, churchCcli?: string | null): PresentationSlide[] {
  const authorsText = song.authors.map((a) => a.name).join(", ");
  const creditParts: string[] = [];
  if (authorsText) creditParts.push(authorsText);
  if (song.copyright) creditParts.push(song.copyright);
  if (song.publicDomain) creditParts.push(tCurrent("common.publicDomain"));
  if (song.ccliSong) creditParts.push(tCurrent("common.songCcli", { ccli: song.ccliSong }));
  if (churchCcli) creditParts.push(tCurrent("common.churchCcli", { ccli: churchCcli }));
  const footerCredits = song.isNote ? null : creditParts.join(" • ") || null;
  const licenseRequired =
    !song.isNote &&
    !song.publicDomain &&
    Boolean(song.copyright || song.ccliSong || churchCcli);

  const slides: PresentationSlide[] = [];

  if (!song.isNote) {
    const coverSource =
      song.coverSourceSubtitle !== undefined ? song.coverSourceSubtitle : song.sourceSubtitle;
    const hasManagedSubtitle = coverSource !== undefined && coverSource !== null;
    const coverSourceLabel = hasManagedSubtitle
      ? coverSource!
          .split(/\s*[•·]\s*/)
          .map((part) => part.trim())
          .filter((part) => part.length > 0 && !/https?:\/\//i.test(part))
          .join("  •  ")
      : song.number
        ? `#${song.number}`
        : null;

    const displayTitle = formatSongTitle(song.title);
    slides.push({
      id: `${song.uuid}-cover`,
      kind: "cover",
      title: displayTitle,
      subtitle: [
        coverSourceLabel || null,
        song.toneName ? tCurrent("common.keyPrefix", { tone: song.toneName }) : null,
        authorsText || null,
      ]
        .filter(Boolean)
        .join("  •  "),
      text: displayTitle,
      tone: song.toneName,
      footerCredits,
      licenseRequired,
    });
  }

  const displaySongTitle = formatSongTitle(song.title);
  for (const slide of song.slides) {
    const cleanText = stripChords(slide.chordText || slide.text);
    slides.push({
      id: slide.uuid,
      kind: song.isNote ? "note" : "lyric",
      section: slide.section,
      title: song.isMix ? formatSongTitle(slide.mixTitle || song.title) : displaySongTitle,
      text: cleanText,
      chordText: slide.chordText,
      tone: slide.tone || song.toneName,
      durationSeconds: slide.durationSeconds,
      footerCredits,
      licenseRequired,
    });
  }

  if (!song.isNote) {
    const endLabel = tCurrent("common.endMarker");
    slides.push({
      id: `${song.uuid}-end`,
      kind: "end",
      section: endLabel,
      title: displaySongTitle,
      text: endLabel,
      footerCredits,
      licenseRequired,
    });
  }

  return slides;
}

/**
 * Auto-paginates long text into sub-slides (`1/2`, `2/2`, ...) respecting word boundaries
 * and explicit line breaks so Operator and External Projector display identical cuts.
 */
export function paginateLongText(text: string, maxCharsPerPage: number): string[] {
  const clean = text.trim();
  if (!clean) return [""];
  const limit = Math.max(40, maxCharsPerPage);
  if (clean.length <= limit) return [clean];

  const paragraphs = clean.split("\n");
  const pages: string[] = [];
  let current = "";

  const pushWord = (word: string) => {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= limit) {
      current += ` ${word}`;
    } else {
      pages.push(current.trim());
      current = word;
    }
  };

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    if (current && current.length + 1 + para.length <= limit) {
      current += `\n${para.trim()}`;
      continue;
    }

    if (current) {
      pages.push(current.trim());
      current = "";
    }

    for (const word of words) {
      pushWord(word);
    }
  }

  if (current.trim()) {
    pages.push(current.trim());
  }

  return pages.length > 0 ? pages : [clean];
}

/**
 * Estimates the ideal character capacity for a 16:9 stage given the base font size.
 * Used identically on Operator preview and External Projector so page splits match 1:1.
 */
export function estimatePageCharCapacity(fontSizePx: number): number {
  const clamped = Math.max(24, Math.min(160, fontSizePx));
  // Larger font -> fewer characters fit per slide
  const ratio = 46 / clamped;
  return Math.max(40, Math.round(240 * ratio * ratio));
}

/**
 * Builds one or more sub-slides (`1/N`) for a Bible verse depending on overflow mode.
 */
export function buildBibleVerseSlides(
  verse: BibleVerse,
  bibleName: string,
  overflowMode: "auto_paginate" | "scroll_sync",
  baseFontSize: number,
  attribution?: string | null,
  copyrightNotice?: string | null,
  isPublicDomain = true,
  isSectionStart = true
): PresentationSlide[] {
  const reference = `${verse.bookName} ${verse.chapter}:${verse.verse}`;
  const footer = [bibleName, attribution, copyrightNotice].filter(Boolean).join(" • ");
  const licenseRequired = !isPublicDomain;

  if (overflowMode === "scroll_sync") {
    return [
      {
        id: `bible-${verse.bibleCode}-${verse.bookIndex}-${verse.chapter}-${verse.verse}`,
        kind: "bible",
        title: reference,
        subtitle: verse.sectionTitle ?? undefined,
        bibleCode: verse.bibleCode,
        isSectionStart,
        text: verse.text,
        footerCredits: footer || null,
        licenseRequired,
      },
    ];
  }

  const capacity = estimatePageCharCapacity(baseFontSize);
  const chunks = paginateLongText(verse.text, capacity);
  return chunks.map((chunk, idx) => ({
    id: `bible-${verse.bibleCode}-${verse.bookIndex}-${verse.chapter}-${verse.verse}-${idx}`,
    kind: "bible",
    title: reference,
    subtitle: verse.sectionTitle ?? undefined,
    bibleCode: verse.bibleCode,
    isSectionStart: idx === 0 ? isSectionStart : false,
    text: chunk,
    subPageIndex: chunks.length > 1 ? idx + 1 : undefined,
    subPageTotal: chunks.length > 1 ? chunks.length : undefined,
    footerCredits: footer || null,
    licenseRequired,
  }));
}

export interface SlideLineFormattingOptions {
  enforceMaxCharsPerLine: boolean;
  maxCharsPerLine: number;
  splitLongSlides: boolean;
  maxLinesPerSlide: number;
}

/**
 * Wraps each line of `text` so it does not exceed `maxChars` characters,
 * strictly respecting word boundaries (never breaking a word mid-word).
 * Preserves existing explicit line breaks.
 */
export function wrapTextByMaxChars(text: string, maxChars: number): string {
  const limit = Math.max(8, Math.floor(maxChars));
  const rawLines = text.split("\n");
  const out: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      out.push("");
      continue;
    }
    if (trimmed.length <= limit) {
      out.push(trimmed);
      continue;
    }

    const words = trimmed.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) {
      out.push(current);
    }
  }

  return out.join("\n");
}

/**
 * Splits an array of lines into visually balanced chunks, each having at most `maxLines` lines.
 */
function splitLinesIntoBalancedChunks(lines: string[], maxLines: number): string[][] {
  const limit = Math.max(1, Math.floor(maxLines));
  if (lines.length <= limit) return [lines];

  const numChunks = Math.ceil(lines.length / limit);
  const baseSize = Math.floor(lines.length / numChunks);
  const remainder = lines.length % numChunks;
  const chunks: string[][] = [];
  let cursor = 0;

  for (let i = 0; i < numChunks; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    chunks.push(lines.slice(cursor, cursor + size));
    cursor += size;
  }

  return chunks;
}

/**
 * Dynamically formats slides at projection time (without mutating stored DB lyrics):
 * 1. If `enforceMaxCharsPerLine` is enabled, wraps lines at `maxCharsPerLine` on word boundaries.
 * 2. If `splitLongSlides` is enabled, splits any lyric/note/bible slide with more than
 *    `maxLinesPerSlide` lines into balanced sub-slides (`1/2`, `2/2`, ...).
 */
export function applySlideLineFormatting(
  slides: PresentationSlide[],
  options: SlideLineFormattingOptions
): PresentationSlide[] {
  if (!options.enforceMaxCharsPerLine && !options.splitLongSlides) {
    return slides;
  }

  const maxLines = Math.max(1, Math.floor(options.maxLinesPerSlide));
  const result: PresentationSlide[] = [];

  for (const slide of slides) {
    if (slide.kind === "cover" || slide.kind === "end") {
      result.push(slide);
      continue;
    }

    const formattedText = options.enforceMaxCharsPerLine
      ? wrapTextByMaxChars(slide.text, options.maxCharsPerLine)
      : slide.text;

    if (!options.splitLongSlides) {
      result.push(formattedText === slide.text ? slide : { ...slide, text: formattedText });
      continue;
    }

    const explicitLines = formattedText.split("\n");
    // Bible verses are stored as a single paragraph without '\n'. When splitLongSlides is ON
    // even without enforceMaxCharsPerLine, estimate visual lines using maxCharsPerLine so long
    // verses split cleanly on word boundaries without forcing hard '\n' breaks inside each chunk.
    const useVirtualWrapForBible =
      slide.kind === "bible" &&
      !options.enforceMaxCharsPerLine &&
      explicitLines.length <= maxLines;

    const lines = useVirtualWrapForBible
      ? wrapTextByMaxChars(formattedText, options.maxCharsPerLine).split("\n")
      : explicitLines;

    if (lines.length <= maxLines) {
      result.push(formattedText === slide.text ? slide : { ...slide, text: formattedText });
      continue;
    }

    const chunks = splitLinesIntoBalancedChunks(lines, maxLines);
    const rawChordLines = slide.chordText ? slide.chordText.split("\n") : null;
    const canSliceChords =
      !useVirtualWrapForBible && rawChordLines !== null && rawChordLines.length === lines.length;
    let chordCursor = 0;

    chunks.forEach((chunk, idx) => {
      const chunkChordText =
        canSliceChords && rawChordLines
          ? rawChordLines.slice(chordCursor, chordCursor + chunk.length).join("\n")
          : undefined;
      chordCursor += chunk.length;

      result.push({
        ...slide,
        id: `${slide.id}::part-${idx + 1}`,
        text: useVirtualWrapForBible ? chunk.join(" ") : chunk.join("\n"),
        chordText: chunkChordText ?? null,
        isSectionStart: idx === 0 ? slide.isSectionStart : false,
        subPageIndex: idx + 1,
        subPageTotal: chunks.length,
      });
    });
  }

  return result;
}

const fontFitCache = new Map<string, number>();

/**
 * Binary-search auto-fit font size calculation (with cache by text/dimensions)
 * ensuring lyrics fit comfortably inside the 16:9 projection canvas without clipping.
 */
export function computeAutoFitFontSize(
  text: string,
  containerWidth: number,
  containerHeight: number,
  minSize = 20,
  maxSize = 84
): number {
  const clean = stripChords(text).trim();
  if (!clean || containerWidth <= 0 || containerHeight <= 0) return minSize;

  const key = `${clean.length}:${clean.split("\n").length}:${Math.round(containerWidth)}x${Math.round(containerHeight)}:${minSize}-${maxSize}`;
  const cached = fontFitCache.get(key);
  if (cached !== undefined) return cached;

  const lines = clean.split("\n");
  const usableW = containerWidth * 0.92;
  const usableH = containerHeight * 0.80;

  let lo = minSize;
  let hi = maxSize;
  let best = minSize;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const avgCharWidth = mid * 0.56;
    const lineHeight = mid * 1.32;
    let totalVisualLines = 0;

    for (const line of lines) {
      const chars = Math.max(1, line.length);
      const maxCharsPerLine = Math.max(1, Math.floor(usableW / avgCharWidth));
      totalVisualLines += Math.ceil(chars / maxCharsPerLine);
    }

    const totalHeight = totalVisualLines * lineHeight;
    if (totalHeight <= usableH) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (fontFitCache.size > 500) {
    fontFitCache.clear();
  }
  fontFitCache.set(key, best);
  return best;
}
