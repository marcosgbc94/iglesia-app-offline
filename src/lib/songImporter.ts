import { hasChordTokens } from "@/lib/chordpro";
import { splitTextIntoSlides } from "@/lib/slideEditorParser";
import { tCurrent } from "@/i18n";
import type { SongSlideInput, SongSummary } from "@/types/models";

export interface ParsedImportedSong {
  id: string;
  fileName: string;
  format: "txt" | "chordpro" | "openlyrics" | "holyrics";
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
    .replace(/^\d+\s*[-_.]\s*/, "")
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
    title: title || cleanFileNameTitle(fileName) || tCurrent("common.untitledSong"),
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
    title: title || cleanFileNameTitle(fileName) || tCurrent("common.untitledSong"),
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
  const authors: string[] = [];
  let toneName: string | null = null;
  let copyright: string | null = null;
  let ccliSong: string | null = null;
  let bodyStart = 0;

  // Parse optional metadata header lines at top of .txt
  while (bodyStart < Math.min(lines.length, 8)) {
    const raw = lines[bodyStart]?.trim() ?? "";
    if (!raw) {
      if (bodyStart > 0) {
        bodyStart += 1;
        break;
      }
      bodyStart += 1;
      continue;
    }
    const titleMatch = raw.match(/^(?:t[ií]tulo|title)\s*:\s*(.+)$/i);
    if (titleMatch) {
      title = titleMatch[1].trim();
      bodyStart += 1;
      continue;
    }
    const authorMatch = raw.match(/^(?:autor(?:es)?|artista|author|artist)\s*:\s*(.+)$/i);
    if (authorMatch) {
      for (const a of authorMatch[1].split(/[,;/]/).map((s) => s.trim()).filter(Boolean)) {
        if (!authors.includes(a)) authors.push(a);
      }
      bodyStart += 1;
      continue;
    }
    const toneMatch = raw.match(/^(?:tono|tonalidad|key)\s*:\s*(.+)$/i);
    if (toneMatch) {
      toneName = toneMatch[1].trim() || null;
      bodyStart += 1;
      continue;
    }
    const ccliMatch = raw.match(/^ccli\s*(?:#|n[°o]\.?)?\s*:\s*(.+)$/i);
    if (ccliMatch) {
      ccliSong = ccliMatch[1].trim() || null;
      bodyStart += 1;
      continue;
    }
    const copyMatch = raw.match(/^(?:copyright|derechos)\s*:\s*(.+)$/i);
    if (copyMatch) {
      copyright = copyMatch[1].trim() || null;
      bodyStart += 1;
      continue;
    }
    break;
  }

  const body = lines.slice(bodyStart).join("\n").trim();
  const parsedSlides = splitTextIntoSlides(body, { maxCharsPerLine });

  return {
    id: crypto.randomUUID(),
    fileName,
    format: "txt",
    title: title || tCurrent("common.untitledSong"),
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

function parseHolyricsSongObject(
  fileName: string,
  obj: Record<string, unknown>,
  maxCharsPerLine?: number
): ParsedImportedSong | null {
  const titleRaw =
    (typeof obj.title === "string" && obj.title.trim()) ||
    (typeof obj.titulo === "string" && obj.titulo.trim()) ||
    (typeof obj.name === "string" && obj.name.trim()) ||
    "";

  const authors: string[] = [];
  const rawAuthor = obj.artist ?? obj.author ?? obj.autor ?? obj.compositor;
  if (typeof rawAuthor === "string" && rawAuthor.trim()) {
    for (const a of rawAuthor.split(/[,;/]/).map((s) => s.trim()).filter(Boolean)) {
      if (!authors.includes(a)) authors.push(a);
    }
  } else if (Array.isArray(rawAuthor)) {
    for (const item of rawAuthor) {
      if (typeof item === "string" && item.trim() && !authors.includes(item.trim())) {
        authors.push(item.trim());
      }
    }
  }

  const toneRaw = obj.tone ?? obj.key ?? obj.tono;
  const toneName = typeof toneRaw === "string" && toneRaw.trim() ? toneRaw.trim() : null;
  const copyRaw = obj.copyright;
  const copyright = typeof copyRaw === "string" && copyRaw.trim() ? copyRaw.trim() : null;
  const ccliRaw = obj.ccli ?? obj.ccli_number ?? obj.ccliSong;
  const ccliSong =
    typeof ccliRaw === "string" || typeof ccliRaw === "number"
      ? String(ccliRaw).trim() || null
      : null;

  const slides: SongSlideInput[] = [];
  let sortIdx = 0;

  if (Array.isArray(obj.lyrics)) {
    for (const entry of obj.lyrics) {
      if (!entry || typeof entry !== "object") continue;
      const rec = entry as Record<string, unknown>;
      const rawText =
        typeof rec.text === "string"
          ? rec.text
          : typeof rec.texto === "string"
            ? rec.texto
            : "";
      const desc =
        typeof rec.description === "string" && rec.description.trim()
          ? rec.description.trim()
          : typeof rec.section === "string" && rec.section.trim()
            ? rec.section.trim()
            : `Estrofa ${sortIdx + 1}`;
      if (!rawText.trim()) continue;
      const parts = splitTextIntoSlides(rawText, {
        defaultSection: desc,
        maxCharsPerLine,
      });
      for (const p of parts) {
        sortIdx += 1;
        slides.push({
          sortOrder: sortIdx,
          section: p.section || desc,
          text: p.text,
          chordText: hasChordTokens(p.text) ? p.text : null,
          durationSeconds: null,
          mixTitle: null,
          tone: null,
        });
      }
    }
  } else if (typeof obj.lyrics === "string" && obj.lyrics.trim()) {
    const parts = splitTextIntoSlides(obj.lyrics, { maxCharsPerLine });
    for (const p of parts) {
      sortIdx += 1;
      slides.push({
        sortOrder: sortIdx,
        section: p.section,
        text: p.text,
        chordText: hasChordTokens(p.text) ? p.text : null,
        durationSeconds: null,
        mixTitle: null,
        tone: null,
      });
    }
  } else if (typeof obj.text === "string" && obj.text.trim()) {
    const parts = splitTextIntoSlides(obj.text, { maxCharsPerLine });
    for (const p of parts) {
      sortIdx += 1;
      slides.push({
        sortOrder: sortIdx,
        section: p.section,
        text: p.text,
        chordText: hasChordTokens(p.text) ? p.text : null,
        durationSeconds: null,
        mixTitle: null,
        tone: null,
      });
    }
  }

  if (slides.length === 0) return null;

  return {
    id: crypto.randomUUID(),
    fileName,
    format: "holyrics",
    title: titleRaw || cleanFileNameTitle(fileName) || tCurrent("common.untitledSong"),
    authors,
    toneName,
    copyright,
    ccliSong,
    slides,
  };
}

function parseHolyricsJson(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong[] {
  try {
    const parsed: unknown = JSON.parse(content);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).songs)
        ? ((parsed as Record<string, unknown>).songs as unknown[])
        : [parsed];

    const out: ParsedImportedSong[] = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const song = parseHolyricsSongObject(fileName, item as Record<string, unknown>, maxCharsPerLine);
      if (song) out.push(song);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Parses a `.txt`, `.cho`/`.chordpro`, OpenLyrics `.xml`, or Holyrics `.json` file
 * into one or more structured songs ready to save.
 */
export function parseSongFilesContent(
  fileName: string,
  content: string,
  maxCharsPerLine?: number
): ParsedImportedSong[] {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();
  if (lower.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const jsonSongs = parseHolyricsJson(fileName, content, maxCharsPerLine);
    if (jsonSongs.length > 0) return jsonSongs;
  }
  const single = parseSongFile(fileName, content, maxCharsPerLine);
  return single.slides.length > 0 ? [single] : [];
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

export interface DuplicateSongGroup {
  id: string;
  reason: "exact" | "similar";
  similarityPct: number;
  songs: SongSummary[];
}

function diceSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      intersection += 1;
    }
  }
  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

/**
 * Finds groups of active songs with identical or highly similar normalized titles,
 * skipping pairs that are already linked under the same `versionGroupUuid`.
 */
export function findDuplicateSongGroups(songs: SongSummary[]): DuplicateSongGroup[] {
  const activeSongs = songs.filter((s) => s.active);
  const keys = activeSongs.map((s) => normalizeSongTitleKey(s.title));
  const visited = new Set<number>();
  const groups: DuplicateSongGroup[] = [];

  for (let i = 0; i < activeSongs.length; i++) {
    if (visited.has(i) || !keys[i]) continue;
    const base = activeSongs[i];
    const baseKey = keys[i];
    const cluster: number[] = [i];
    let minSim = 1;

    for (let j = i + 1; j < activeSongs.length; j++) {
      if (visited.has(j) || !keys[j]) continue;
      const cand = activeSongs[j];
      // Skip if already explicitly linked as versions of the same song
      if (base.versionGroupUuid && base.versionGroupUuid === cand.versionGroupUuid) {
        continue;
      }
      const candKey = keys[j];
      const sim = baseKey === candKey ? 1 : diceSimilarity(baseKey, candKey);
      if (sim >= 0.84) {
        cluster.push(j);
        if (sim < minSim) minSim = sim;
      }
    }

    if (cluster.length >= 2) {
      for (const idx of cluster) visited.add(idx);
      groups.push({
        id: `dup-${base.uuid}`,
        reason: minSim >= 0.999 ? "exact" : "similar",
        similarityPct: Math.round(minSim * 100),
        songs: cluster.map((idx) => activeSongs[idx]),
      });
    }
  }

  return groups.sort((a, b) => b.similarityPct - a.similarityPct);
}
