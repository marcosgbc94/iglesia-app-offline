import type { BibleVerse, PresentationSlide, Song } from "@/types/models";
import { stripChords } from "@/lib/chordpro";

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
  if (song.publicDomain) creditParts.push("Dominio Público");
  if (song.ccliSong) creditParts.push(`CCLI Canción #${song.ccliSong}`);
  if (churchCcli) creditParts.push(`CCLI Iglesia #${churchCcli}`);
  const footerCredits = song.isNote ? null : creditParts.join(" • ") || null;

  const slides: PresentationSlide[] = [];

  if (!song.isNote) {
    slides.push({
      id: `${song.uuid}-cover`,
      kind: "cover",
      title: song.title,
      subtitle: [
        song.number ? `#${song.number}` : null,
        song.toneName ? `Tono: ${song.toneName}` : null,
        authorsText || null,
      ]
        .filter(Boolean)
        .join("  •  "),
      text: song.title,
      tone: song.toneName,
      footerCredits,
    });
  }

  for (const slide of song.slides) {
    const cleanText = stripChords(slide.text);
    slides.push({
      id: slide.uuid,
      kind: song.isNote ? "note" : "lyric",
      section: slide.section,
      title: song.isMix ? slide.mixTitle || song.title : song.title,
      text: cleanText,
      chordText: slide.chordText,
      tone: slide.tone || song.toneName,
      durationSeconds: slide.durationSeconds,
      footerCredits,
    });
  }

  if (!song.isNote) {
    slides.push({
      id: `${song.uuid}-end`,
      kind: "end",
      section: "FIN",
      title: song.title,
      text: "FIN",
      footerCredits,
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
  const clamped = Math.max(24, Math.min(96, fontSizePx));
  // Larger font -> fewer characters fit per slide
  const ratio = 46 / clamped;
  return Math.max(70, Math.round(240 * ratio * ratio));
}

/**
 * Builds one or more sub-slides (`1/N`) for a Bible verse depending on overflow mode.
 */
export function buildBibleVerseSlides(
  verse: BibleVerse,
  bibleName: string,
  overflowMode: "auto_paginate" | "scroll_sync",
  baseFontSize: number,
  attribution?: string | null
): PresentationSlide[] {
  const reference = `${verse.bookName} ${verse.chapter}:${verse.verse}`;
  const footer = [bibleName, attribution].filter(Boolean).join(" • ");

  if (overflowMode === "scroll_sync") {
    return [
      {
        id: `bible-${verse.bibleCode}-${verse.bookIndex}-${verse.chapter}-${verse.verse}`,
        kind: "bible",
        title: reference,
        subtitle: verse.sectionTitle ?? undefined,
        text: verse.text,
        footerCredits: footer || null,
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
    text: chunk,
    subPageIndex: chunks.length > 1 ? idx + 1 : undefined,
    subPageTotal: chunks.length > 1 ? chunks.length : undefined,
    footerCredits: footer || null,
  }));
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
  const usableW = containerWidth * 0.86;
  const usableH = containerHeight * 0.72;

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
