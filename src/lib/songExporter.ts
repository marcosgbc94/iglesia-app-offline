import { stripChords } from "@/lib/chordpro";
import type { Song } from "@/types/models";

export function formatSongAsChordPro(song: Song): string {
  const lines: string[] = [];
  lines.push(`{title: ${song.title}}`);
  if (song.authors.length > 0) {
    lines.push(`{artist: ${song.authors.map((a) => a.name).join(", ")}}`);
  }
  if (song.toneName) {
    lines.push(`{key: ${song.toneName}}`);
  }
  if (song.ccliSong) {
    lines.push(`{ccli: ${song.ccliSong}}`);
  }
  if (song.copyright) {
    lines.push(`{copyright: ${song.copyright}}`);
  }
  lines.push("");

  for (const slide of song.slides) {
    const header = slide.mixTitle
      ? `${slide.mixTitle}${slide.section ? ` — ${slide.section}` : ""}`
      : slide.section;
    if (header) {
      lines.push(`{comment: ${header}}`);
    }
    lines.push((slide.chordText || slide.text).trim());
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export function formatSongAsPlainText(song: Song): string {
  const lines: string[] = [];
  lines.push(`Título: ${song.title}`);
  if (song.authors.length > 0) {
    lines.push(`Autores: ${song.authors.map((a) => a.name).join(", ")}`);
  }
  if (song.toneName) {
    lines.push(`Tono: ${song.toneName}`);
  }
  lines.push("");

  for (const slide of song.slides) {
    const header = slide.mixTitle
      ? `${slide.mixTitle}${slide.section ? ` — ${slide.section}` : ""}`
      : slide.section;
    if (header) {
      lines.push(`${header}:`);
    }
    lines.push(stripChords(slide.text).trim());
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export function formatSongsBundle(songs: Song[], format: "cho" | "txt"): string {
  const sep = "\n========================================\n\n";
  return songs
    .map((s) => (format === "cho" ? formatSongAsChordPro(s) : formatSongAsPlainText(s)))
    .join(sep);
}

export function sanitizeSongFileName(title: string): string {
  return (
    title
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9\s_-]/g, "")
      .replace(/\s+/g, "-")
      .toLowerCase()
      .slice(0, 60) || "cancion"
  );
}
