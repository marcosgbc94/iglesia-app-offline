/**
 * Lightweight, zero-dependency A4 PDF 1.4 generator for daily activity reports.
 * Uses standard Type1 Helvetica / Helvetica-Bold fonts with WinAnsiEncoding so
 * Spanish/Latin characters (á, é, í, ó, ú, ñ, ¿, ¡, •, —) render cleanly offline.
 */

export interface DailyActivityPdfInput {
  title: string;
  subtitle: string;
  generatedLabel: string;
  summarySongsLabel: string;
  summarySongsCount: number;
  summaryChaptersLabel: string;
  summaryChaptersCount: number;
  summaryVersesLabel: string;
  summaryVersesCount: number;
  songsSectionTitle: string;
  songsEmptyText: string;
  chaptersSectionTitle: string;
  chaptersEmptyText: string;
  pageLabel: (page: number, total: number) => string;
  songs: { label: string; countLabel: string }[];
  chapters: { label: string; extra?: string | null; countLabel: string }[];
}

// Special WinAnsi characters outside 0x20..0xFF direct Latin-1 mapping
const WIN_ANSI_EXTRA: Record<number, number> = {
  0x2013: 0x96, // en dash
  0x2014: 0x97, // em dash
  0x2018: 0x91, // left single quote
  0x2019: 0x92, // right single quote
  0x201c: 0x93, // left double quote
  0x201d: 0x94, // right double quote
  0x2022: 0x95, // bullet
  0x2026: 0x85, // ellipsis
  0x20ac: 0x80, // euro
};

function encodePdfWinAnsiLiteral(text: string): string {
  let out = "(";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      byte = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      byte = code;
    } else if (WIN_ANSI_EXTRA[code] !== undefined) {
      byte = WIN_ANSI_EXTRA[code];
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += "\\" + String.fromCharCode(byte);
    } else if (byte >= 0x20 && byte <= 0x7e) {
      out += String.fromCharCode(byte);
    } else {
      out += "\\" + byte.toString(8).padStart(3, "0");
    }
  }
  out += ")";
  return out;
}

function wrapLine(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w.length > maxChars ? w.slice(0, maxChars - 1) + "…" : w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += " " + w;
    } else {
      lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars - 1) + "…" : w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a valid binary PDF (Uint8Array) for the Daily Activity detail dialog.
 */
export function buildDailyActivityPdfBytes(input: DailyActivityPdfInput): Uint8Array {
  const PAGE_W = 595.28; // A4 pt
  const PAGE_H = 841.89;
  const MARGIN_X = 46;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_LIMIT = 56;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let cursorY = PAGE_H - 48;

  const pushNewPage = () => {
    cmds = [];
    pages.push(cmds);
    cursorY = PAGE_H - 48;
  };

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < BOTTOM_LIMIT) {
      pushNewPage();
    }
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    font: "F1" | "F2" = "F1",
    rgb: [number, number, number] = [0.1, 0.12, 0.18]
  ) => {
    cmds.push(
      `BT /${font} ${size} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${encodePdfWinAnsiLiteral(text)} Tj ET`
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    const parts: string[] = ["q"];
    if (fillRgb) {
      parts.push(`${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg`);
    }
    if (strokeRgb) {
      parts.push(
        `0.6 w ${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG`
      );
    }
    parts.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    parts.push(fillRgb && strokeRgb ? "B" : fillRgb ? "f" : "S");
    parts.push("Q");
    cmds.push(parts.join(" "));
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, gray = 0.85) => {
    cmds.push(
      `q 0.6 w ${gray.toFixed(2)} ${gray.toFixed(2)} ${gray.toFixed(2)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`
    );
  };

  // Start page 1
  pushNewPage();

  // Header Banner
  drawRect(MARGIN_X, cursorY - 46, CONTENT_W, 52, [0.09, 0.22, 0.45]);
  drawText(input.title, MARGIN_X + 14, cursorY - 17, 15, "F2", [1, 1, 1]);
  drawText(input.subtitle, MARGIN_X + 14, cursorY - 34, 9.5, "F1", [0.82, 0.89, 0.98]);
  cursorY -= 62;

  drawText(input.generatedLabel, MARGIN_X, cursorY, 8.5, "F1", [0.42, 0.46, 0.54]);
  cursorY -= 18;

  // Summary 3 KPI boxes
  const boxGap = 10;
  const boxW = (CONTENT_W - boxGap * 2) / 3;
  const boxH = 44;
  const summaryBoxes = [
    { label: input.summarySongsLabel, value: String(input.summarySongsCount), accent: [0.15, 0.39, 0.92] as [number, number, number] },
    { label: input.summaryChaptersLabel, value: String(input.summaryChaptersCount), accent: [0.02, 0.52, 0.78] as [number, number, number] },
    { label: input.summaryVersesLabel, value: String(input.summaryVersesCount), accent: [0.06, 0.58, 0.42] as [number, number, number] },
  ];
  summaryBoxes.forEach((box, idx) => {
    const bx = MARGIN_X + idx * (boxW + boxGap);
    drawRect(bx, cursorY - boxH, boxW, boxH, [0.96, 0.97, 0.99], [0.85, 0.88, 0.93]);
    drawText(box.label, bx + 10, cursorY - 15, 8.5, "F1", [0.38, 0.42, 0.5]);
    drawText(box.value, bx + 10, cursorY - 34, 15, "F2", box.accent);
  });
  cursorY -= boxH + 22;

  // Section 1: Songs
  ensureSpace(44);
  drawRect(MARGIN_X, cursorY - 22, CONTENT_W, 22, [0.93, 0.95, 0.98]);
  drawText(`${input.songsSectionTitle} (${input.songs.length})`, MARGIN_X + 10, cursorY - 15, 10.5, "F2", [0.11, 0.18, 0.35]);
  cursorY -= 32;

  if (input.songs.length === 0) {
    drawText(input.songsEmptyText, MARGIN_X + 10, cursorY, 9.5, "F1", [0.45, 0.49, 0.56]);
    cursorY -= 22;
  } else {
    input.songs.forEach((song, idx) => {
      const wrapped = wrapLine(song.label, 68);
      const rowH = Math.max(20, wrapped.length * 13 + 7);
      ensureSpace(rowH + 6);
      drawText(`${idx + 1}.`, MARGIN_X + 8, cursorY - 11, 9.5, "F2", [0.15, 0.39, 0.92]);
      wrapped.forEach((line, lIdx) => {
        drawText(line, MARGIN_X + 30, cursorY - 11 - lIdx * 13, 9.5, "F1", [0.12, 0.14, 0.2]);
      });
      drawText(song.countLabel, MARGIN_X + CONTENT_W - 42, cursorY - 11, 9.5, "F2", [0.35, 0.4, 0.48]);
      drawLine(MARGIN_X, cursorY - rowH, MARGIN_X + CONTENT_W, cursorY - rowH, 0.9);
      cursorY -= rowH;
    });
    cursorY -= 14;
  }

  // Section 2: Bible Chapters
  ensureSpace(44);
  drawRect(MARGIN_X, cursorY - 22, CONTENT_W, 22, [0.92, 0.96, 0.99]);
  drawText(`${input.chaptersSectionTitle} (${input.chapters.length})`, MARGIN_X + 10, cursorY - 15, 10.5, "F2", [0.05, 0.32, 0.52]);
  cursorY -= 32;

  if (input.chapters.length === 0) {
    drawText(input.chaptersEmptyText, MARGIN_X + 10, cursorY, 9.5, "F1", [0.45, 0.49, 0.56]);
    cursorY -= 22;
  } else {
    input.chapters.forEach((ch, idx) => {
      const titleLines = wrapLine(ch.label, 62);
      const extraLines = ch.extra ? wrapLine(ch.extra, 66) : [];
      const rowH = Math.max(22, titleLines.length * 13 + extraLines.length * 11 + 8);
      ensureSpace(rowH + 6);
      drawText(`${idx + 1}.`, MARGIN_X + 8, cursorY - 11, 9.5, "F2", [0.02, 0.52, 0.78]);
      titleLines.forEach((line, lIdx) => {
        drawText(line, MARGIN_X + 30, cursorY - 11 - lIdx * 13, 9.5, "F2", [0.12, 0.14, 0.2]);
      });
      extraLines.forEach((line, lIdx) => {
        drawText(
          line,
          MARGIN_X + 30,
          cursorY - 11 - titleLines.length * 13 - lIdx * 11,
          8.5,
          "F1",
          [0.42, 0.46, 0.54]
        );
      });
      drawText(ch.countLabel, MARGIN_X + CONTENT_W - 62, cursorY - 11, 9, "F2", [0.02, 0.52, 0.78]);
      drawLine(MARGIN_X, cursorY - rowH, MARGIN_X + CONTENT_W, cursorY - rowH, 0.9);
      cursorY -= rowH;
    });
  }

  // Add footer page numbers on every page
  const totalPages = pages.length;
  pages.forEach((pageCmds, pIdx) => {
    pageCmds.push(
      `q 0.5 w 0.85 0.85 0.85 RG ${MARGIN_X.toFixed(2)} 38.00 m ${(MARGIN_X + CONTENT_W).toFixed(2)} 38.00 l S Q`
    );
    const label = input.pageLabel(pIdx + 1, totalPages);
    pageCmds.push(
      `BT /F1 8.5 Tf 0.45 0.48 0.55 rg ${(MARGIN_X + CONTENT_W - 55).toFixed(2)} 24.00 Td ${encodePdfWinAnsiLiteral(label)} Tj ET`
    );
  });

  // Assemble PDF objects
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs of (Page, ContentStream)
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  // Placeholder slots 1..4
  objects.push(""); // 1: Catalog
  objects.push(""); // 2: Pages
  objects.push(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  ); // 3
  objects.push(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  ); // 4

  for (const pageCmds of pages) {
    const stream = pageCmds.join("\n");
    const pageObjNum = objects.length + 1;
    const contentObjNum = pageObjNum + 1;
    pageObjNums.push(pageObjNum);

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`
    );
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>`;

  // Serialize to ASCII/Latin-1 bytes with exact xref offsets
  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}
