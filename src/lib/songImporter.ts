import { hasChordTokens } from "@/lib/chordpro";
import { splitTextIntoSlides } from "@/lib/slideEditorParser";
import type { SongSlideInput } from "@/types/models";

export interface ParsedImportedSong {
  id: string;
  fileName: string;
  format: "txt" | "chordpro" | "openlyrics";
  title: string;
  authors: string[];
  toneName: string | null;
  copyright: string | null;
  ccliSong: string | null;
  slides: SongSlideInput[];
}

function cleanFileNameTitle(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSongTitleKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ");
}

function parseChordProSong(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong {
  let title = "";
  const authors: string[] = [];
  let toneName: string | null = null;
  let copyright: string | null = null;
  let ccliSong: string | null = null;

  const bodyLines: string[] = [];
  const rawLines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  for (const line of rawLines) {
    const dir = line.trim().match(/^\{([a-zA-Z_-]+)(?:\s*:\s*(.*))?\}$/);
    if (dir) {
      const key = dir[1].toLowerCase();
      const val = (dir[2] ?? "").trim();
      if (key === "title" || key === "t") {
        if (val) title = val;
      } else if (key === "artist" || key === "author" || key === "composer" || key === "subtitle" || key === "st") {
        if (val && !authors.includes(val)) authors.push(val);
      } else if (key === "key") {
        if (val) toneName = val;
      } else if (key === "copyright") {
        if (val) copyright = val;
      } else if (key === "ccli") {
        if (val) ccliSong = val;
      } else if (key === "comment" || key === "c") {
        if (val) bodyLines.push(`${val}:`);
      } else if (key === "soc" || key === "start_of_chorus") {
        bodyLines.push("Coro:");
      } else if (key === "sov" || key === "start_of_verse") {
        bodyLines.push("Estrofa:");
      } else if (key === "sob" || key === "start_of_bridge") {
        bodyLines.push("Puente:");
      } else if (key === "eoc" || key === "eov" || key === "eob" || key.startsWith("end_of_")) {
        bodyLines.push("");
      }
      continue;
    }
    bodyLines.push(line);
  }

  const parsedSlides = splitTextIntoSlides(bodyLines.join("\n"), {
    maxCharsPerLine,
  });

  return {
    id: crypto.randomUUID(),
    fileName,
    format: "chordpro",
    title: title || cleanFileNameTitle(fileName) || "Canción sin título",
    authors,
    toneName,
    copyright,
    ccliSong,
    slides: parsedSlides.map((s, idx) => ({
      sortOrder: idx + 1,
      section: s.section,
      text: s.text,
      chordText: hasChordTokens(s.text) ? s.text : null,
      durationSeconds: null,
      mixTitle: null,
      tone: null,
    })),
  };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function mapOpenLyricsVerseName(rawName: string, fallbackIndex: number): string {
  const lower = rawName.trim().toLowerCase();
  const num = lower.match(/\d+/)?.[0];
  if (lower.startsWith("c")) return num ? `Coro ${num}` : "Coro";
  if (lower.startsWith("b")) return num ? `Puente ${num}` : "Puente";
  if (lower.startsWith("p")) return num ? `Pre-Coro ${num}` : "Pre-Coro";
  if (lower.startsWith("i")) return "Intro";
  if (lower.startsWith("e") || lower.startsWith("o")) return "Final";
  if (lower.startsWith("v")) return `Estrofa ${num ?? fallbackIndex}`;
  return rawName.trim() || `Estrofa ${fallbackIndex}`;
}

function parseOpenLyricsXml(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong {
  const titleMatch = content.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : cleanFileNameTitle(fileName);

  const authors: string[] = [];
  const authorRe = /<author(?:\s[^>]*)?>([\s\S]*?)<\/author>/gi;
  let am: RegExpExecArray | null;
  while ((am = authorRe.exec(content)) !== null) {
    const a = decodeXmlEntities(am[1].trim());
    if (a && !authors.includes(a)) authors.push(a);
  }

  const keyMatch = content.match(/<key[^>]*>([\s\S]*?)<\/key>/i);
  const copyrightMatch = content.match(/<copyright[^>]*>([\s\S]*?)<\/copyright>/i);
  const ccliMatch = content.match(/<ccliNo[^>]*>([\s\S]*?)<\/ccliNo>/i);

  const slides: SongSlideInput[] = [];
  const verseRe = /<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi;
  let vm: RegExpExecArray | null;
  let idx = 0;
  while ((vm = verseRe.exec(content)) !== null) {
    const attrs = vm[1] ?? "";
    const nameMatch = attrs.match(/name\s*=\s*["']([^"']+)["']/i);
    const section = mapOpenLyricsVerseName(nameMatch?.[1] ?? "", idx + 1);
    const inner = vm[2]
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/lines>\s*<lines[^>]*>/gi, "\n")
      .replace(/<chord\b[^>]*name=["']([^"']+)["'][^>]*\/?>/gi, "[$1]")
      .replace(/<[^>]+>/g, "");
    const text = decodeXmlEntities(inner)
      .split("\n")
      .map((l) => l.trim())
      .filter((l, i, arr) => l.length > 0 || (i > 0 && i < arr.length - 1))
      .join("\n")
      .trim();
    if (!text) continue;

    const split = splitTextIntoSlides(text, {
      defaultSection: section,
      maxCharsPerLine,
    });
    for (const part of split) {
      idx += 1;
      slides.push({
        sortOrder: idx,
        section: part.section || section,
        text: part.text,
        chordText: hasChordTokens(part.text) ? part.text : null,
        durationSeconds: null,
        mixTitle: null,
        tone: null,
      });
    }
  }

  return {
    id: crypto.randomUUID(),
    fileName,
    format: "openlyrics",
    title: title || cleanFileNameTitle(fileName) || "Canción sin título",
    authors,
    toneName: keyMatch ? decodeXmlEntities(keyMatch[1].trim()) || null : null,
    copyright: copyrightMatch ? decodeXmlEntities(copyrightMatch[1].trim()) || null : null,
    ccliSong: ccliMatch ? decodeXmlEntities(ccliMatch[1].trim()) || null : null,
    slides,
  };
}

function parsePlainTextSong(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const lines = normalized.split("\n");
  let title = cleanFileNameTitle(fileName);
  let bodyStart = 0;

  const explicitTitle = lines[0]?.match(/^(?:t[ií]tulo|title)\s*:\s*(.+)$/i);
  if (explicitTitle) {
    title = explicitTitle[1].trim();
    bodyStart = 1;
  }

  const body = lines.slice(bodyStart).join("\n").trim();
  const parsedSlides = splitTextIntoSlides(body, { maxCharsPerLine });

  return {
    id: crypto.randomUUID(),
    fileName,
    format: "txt",
    title: title || "Canción sin título",
    authors: [],
    toneName: null,
    copyright: null,
    ccliSong: null,
    slides: parsedSlides.map((s, idx) => ({
      sortOrder: idx + 1,
      section: s.section,
      text: s.text,
      chordText: hasChordTokens(s.text) ? s.text : null,
      durationSeconds: null,
      mixTitle: null,
      tone: null,
    })),
  };
}

/**
 * Parses a `.txt`, `.cho`/`.chordpro`, or OpenLyrics `.xml` file into a structured song ready to save.
 */
export function parseSongFile(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();
  if (lower.endsWith(".xml") || trimmed.startsWith("<?xml") || trimmed.startsWith("<song")) {
    return parseOpenLyricsXml(fileName, content, maxCharsPerLine);
  }
  if (
    lower.endsWith(".cho") ||
    lower.endsWith(".chordpro") ||
    lower.endsWith(".chopro") ||
    lower.endsWith(".pro") ||
    /\{(?:title|t|soc|start_of_chorus)\b/i.test(content)
  ) {
    return parseChordProSong(fileName, content, maxCharsPerLine);
  }
  return parsePlainTextSong(fileName, content, maxCharsPerLine);
}
