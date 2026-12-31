import type { ChurchSchedule } from "@/types/models";

export interface PosterPreset {
  id: string;
  bgStops: [string, string];
  accent: string;
  isLight?: boolean;
}

export const POSTER_PRESETS: PosterPreset[] = [
  { id: "midnight", bgStops: ["#0f172a", "#1e1b4b"], accent: "#f59e0b" },
  { id: "royal", bgStops: ["#0c1f3f", "#1e3a8a"], accent: "#38bdf8" },
  { id: "emerald", bgStops: ["#06281e", "#064e3b"], accent: "#34d399" },
  { id: "warm", bgStops: ["#29150b", "#451a03"], accent: "#fbbf24" },
  { id: "crimson", bgStops: ["#2b0b18", "#4c0519"], accent: "#fb7185" },
  { id: "ivory", bgStops: ["#f8fafc", "#e2e8f0"], accent: "#b45309", isLight: true },
];

export type PosterPaperSize = "a4" | "letter" | "a5";
export type PosterBackgroundFit = "cover" | "contain" | "fill";

const PAPER_SPECS: Record<
  PosterPaperSize,
  { canvasW: number; canvasH: number; pdfW: number; pdfH: number; cssPageSize: string }
> = {
  a4: {
    canvasW: 1240,
    canvasH: 1754,
    pdfW: 595.28,
    pdfH: 841.89,
    cssPageSize: "A4 portrait",
  },
  letter: {
    canvasW: 1275,
    canvasH: 1650,
    pdfW: 612,
    pdfH: 792,
    cssPageSize: "letter portrait",
  },
  a5: {
    // 1240 x 1754 keeps the exact A-series layout crisp (~212 DPI at A5 148 x 210 mm)
    canvasW: 1240,
    canvasH: 1754,
    pdfW: 419.53,
    pdfH: 595.28,
    cssPageSize: "A5 portrait",
  },
};

export interface SchedulePosterOptions {
  churchName: string;
  denomination?: string | null;
  address?: string | null;
  pastor?: string | null;
  logoDataUrl?: string | null;
  schedules: ChurchSchedule[];
  dayNames: string[];
  headingTitle: string;
  pastorPrefix: string;
  emptyText: string;
  presetId: string;
  paperSize?: PosterPaperSize;
  backgroundImageUrl?: string | null;
  backgroundImageFit?: PosterBackgroundFit;
  overlayOpacity: number; // 0..0.9
  description?: string | null;
  showLogo?: boolean;
  showDenomination?: boolean;
  showAddress: boolean;
  showPastor: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length >= maxLines) break;
    if (current) lines.push(current);
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

export async function renderSchedulePosterCanvas(
  opts: SchedulePosterOptions
): Promise<HTMLCanvasElement> {
  const spec = PAPER_SPECS[opts.paperSize ?? "a4"] ?? PAPER_SPECS.a4;
  const W = spec.canvasW;
  const H = spec.canvasH;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  const preset = POSTER_PRESETS.find((p) => p.id === opts.presetId) ?? POSTER_PRESETS[0];
  const isLight = Boolean(preset.isLight && !opts.backgroundImageUrl);

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, preset.bgStops[0]);
  grad.addColorStop(1, preset.bgStops[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Optional custom background image
  if (opts.backgroundImageUrl) {
    try {
      const bgImg = await loadImage(opts.backgroundImageUrl);
      const fit = opts.backgroundImageFit ?? "cover";
      if (fit === "fill") {
        ctx.drawImage(bgImg, 0, 0, W, H);
      } else {
        const scale =
          fit === "contain"
            ? Math.min(W / bgImg.naturalWidth, H / bgImg.naturalHeight)
            : Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
        const drawW = bgImg.naturalWidth * scale;
        const drawH = bgImg.naturalHeight * scale;
        const dx = (W - drawW) / 2;
        const dy = (H - drawH) / 2;
        ctx.drawImage(bgImg, dx, dy, drawW, drawH);
      }

      ctx.fillStyle = `rgba(8, 12, 24, ${Math.max(0, Math.min(0.92, opts.overlayOpacity))})`;
      ctx.fillRect(0, 0, W, H);
    } catch {
      // Fallback to gradient
    }
  } else {
    // Subtle decorative radial glow
    const glow = ctx.createRadialGradient(W * 0.5, 220, 40, W * 0.5, 220, 680);
    glow.addColorStop(0, isLight ? "rgba(180, 83, 9, 0.08)" : "rgba(255, 255, 255, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  // Outer decorative frame
  ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 32);
  ctx.stroke();

  const textPrimary = isLight ? "#0f172a" : "#ffffff";
  const textSecondary = isLight ? "#475569" : "rgba(226, 232, 240, 0.85)";
  const cardBg = isLight ? "rgba(255, 255, 255, 0.82)" : "rgba(15, 23, 42, 0.55)";
  const cardBorder = isLight ? "rgba(15, 23, 42, 0.1)" : "rgba(255, 255, 255, 0.16)";

  let cursorY = 128;

  // 3. Church Logo (if uploaded and enabled)
  if ((opts.showLogo ?? true) && opts.logoDataUrl) {
    try {
      const logoImg = await loadImage(opts.logoDataUrl);
      const maxLogo = 148;
      const ratio = Math.min(maxLogo / logoImg.naturalWidth, maxLogo / logoImg.naturalHeight);
      const lw = logoImg.naturalWidth * ratio;
      const lh = logoImg.naturalHeight * ratio;
      ctx.drawImage(logoImg, (W - lw) / 2, cursorY, lw, lh);
      cursorY += lh + 28;
    } catch {
      // ignore invalid logo
    }
  }

  // 4. Church Name & Denomination
  ctx.textAlign = "center";
  ctx.fillStyle = textPrimary;
  ctx.font = '700 54px "Plus Jakarta Sans", "Montserrat", "Segoe UI", sans-serif';
  ctx.fillText(opts.churchName || "Mi Iglesia", W / 2, cursorY + 42, W - 200);
  cursorY += 66;

  if ((opts.showDenomination ?? true) && opts.denomination) {
    ctx.font = '600 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillStyle = preset.accent;
    ctx.fillText(opts.denomination.toUpperCase(), W / 2, cursorY + 24, W - 220);
    cursorY += 44;
  }

  // Accent divider
  ctx.fillStyle = preset.accent;
  drawRoundedRect(ctx, W / 2 - 70, cursorY + 14, 140, 6, 3);
  ctx.fill();
  cursorY += 54;

  // Section Heading
  ctx.fillStyle = textPrimary;
  ctx.font = '800 36px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(opts.headingTitle.toUpperCase(), W / 2, cursorY + 28, W - 220);
  cursorY += 68;

  // 5. Weekly Schedules grouped by day
  const activeSchedules = opts.schedules.filter((s) => s.active);
  const grouped = new Map<number, ChurchSchedule[]>();
  for (const sc of activeSchedules) {
    const arr = grouped.get(sc.dayOfWeek) ?? [];
    arr.push(sc);
    grouped.set(sc.dayOfWeek, arr);
  }
  const dayOrder = Array.from(grouped.keys()).sort((a, b) => a - b);

  // Pre-measure optional description / verse block so schedules don't overlap it
  const descTrimmed = opts.description?.trim() ?? "";
  ctx.font = 'italic 500 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const descLines = descTrimmed ? wrapCanvasLines(ctx, descTrimmed, W - 220, 4) : [];
  const descLineH = 33;
  const descBlockH = descLines.length > 0 ? descLines.length * descLineH + 28 : 0;

  const hasAddress = Boolean(opts.showAddress && opts.address);
  const hasPastor = Boolean(opts.showPastor && opts.pastor);
  const contactBlockH = (hasAddress ? 36 : 0) + (hasPastor ? 32 : 0);
  const bottomPad = 92;
  const footerSpace = Math.max(170, bottomPad + contactBlockH + descBlockH + 24);
  const maxBodyY = H - footerSpace;

  if (dayOrder.length === 0) {
    ctx.fillStyle = textSecondary;
    ctx.font = '500 28px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(opts.emptyText, W / 2, cursorY + 120);
  } else {
    const cardX = 110;
    const cardW = W - 220;

    for (const dayIdx of dayOrder) {
      const items = grouped.get(dayIdx) ?? [];
      const rowH = 66;
      const boxH = 56 + items.length * rowH + 16;
      if (cursorY + boxH > maxBodyY) break;

      ctx.fillStyle = cardBg;
      drawRoundedRect(ctx, cardX, cursorY, cardW, boxH, 20);
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Day header
      ctx.textAlign = "left";
      ctx.fillStyle = preset.accent;
      ctx.font = '800 25px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      const dayLabel = (opts.dayNames[dayIdx] ?? "").toUpperCase();
      ctx.fillText(dayLabel, cardX + 32, cursorY + 40);

      let rowY = cursorY + 66;
      for (const item of items) {
        const timeStr = item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime;

        // Time pill
        ctx.fillStyle = isLight ? "rgba(180, 83, 9, 0.12)" : "rgba(255, 255, 255, 0.12)";
        drawRoundedRect(ctx, cardX + 32, rowY + 4, 210, 44, 10);
        ctx.fill();
        ctx.fillStyle = textPrimary;
        ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(timeStr, cardX + 32 + 105, rowY + 34, 195);

        // Title + optional location
        ctx.textAlign = "left";
        ctx.fillStyle = textPrimary;
        ctx.font = '700 26px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(item.title, cardX + 266, rowY + 26, cardW - 300);

        if (item.location || item.description) {
          ctx.fillStyle = textSecondary;
          ctx.font = '500 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
          const sub = [item.location, item.description].filter(Boolean).join(" · ");
          ctx.fillText(sub, cardX + 266, rowY + 52, cardW - 300);
        }

        rowY += rowH;
      }

      cursorY += boxH + 20;
    }
  }

  // 6. Optional description / verse (below schedules, above address & pastor) + Footer
  ctx.textAlign = "center";
  let footerY = H - bottomPad - contactBlockH - descBlockH;

  if (descLines.length > 0) {
    ctx.fillStyle = isLight ? "#1e293b" : "rgba(248, 250, 252, 0.92)";
    ctx.font = 'italic 500 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    for (const line of descLines) {
      ctx.fillText(line, W / 2, footerY, W - 220);
      footerY += descLineH;
    }
    footerY += 16;
  }

  if (hasAddress && opts.address) {
    ctx.fillStyle = textPrimary;
    ctx.font = '600 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(opts.address, W / 2, footerY, W - 200);
    footerY += 36;
  }
  if (hasPastor && opts.pastor) {
    ctx.fillStyle = textSecondary;
    ctx.font = '500 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`${opts.pastorPrefix}: ${opts.pastor}`, W / 2, footerY, W - 200);
  }

  return canvas;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps a JPEG byte array in a valid single-page PDF 1.4 document.
 */
export function buildSinglePageJpegPdf(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number,
  paperSize: PosterPaperSize = "a4"
): Uint8Array {
  const spec = PAPER_SPECS[paperSize] ?? PAPER_SPECS.a4;
  const pageW = spec.pdfW;
  const pageH = spec.pdfH;
  const encoder = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1: Catalog
  offsets.push(byteLen);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets.push(byteLen);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  offsets.push(byteLen);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (JPEG)
  offsets.push(byteLen);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Content stream
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  offsets.push(byteLen);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr("endstream\nendobj\n");

  // xref
  const xrefPos = byteLen;
  pushStr(`xref\n0 ${offsets.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`
  );

  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export async function exportSchedulePosterPdfBytes(
  opts: SchedulePosterOptions
): Promise<Uint8Array> {
  const canvas = await renderSchedulePosterCanvas(opts);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64 = dataUrl.split(",")[1] ?? "";
  const jpegBytes = base64ToUint8Array(base64);
  return buildSinglePageJpegPdf(jpegBytes, canvas.width, canvas.height, opts.paperSize ?? "a4");
}

export async function exportSchedulePosterPngBytes(
  opts: SchedulePosterOptions
): Promise<Uint8Array> {
  const canvas = await renderSchedulePosterCanvas(opts);
  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.split(",")[1] ?? "";
  return base64ToUint8Array(base64);
}

export async function printSchedulePoster(opts: SchedulePosterOptions): Promise<void> {
  const canvas = await renderSchedulePosterCanvas(opts);
  const dataUrl = canvas.toDataURL("image/png");
  const spec = PAPER_SPECS[opts.paperSize ?? "a4"] ?? PAPER_SPECS.a4;
  const pageCssSize = spec.cssPageSize;
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${pageCssSize}; margin: 0; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #fff; }
  img { display: block; width: 100vw; height: 100vh; object-fit: contain; }
</style>
</head>
<body>
  <img id="poster" src="${dataUrl}" />
</body>
</html>`);
  doc.close();

  const img = doc.getElementById("poster") as HTMLImageElement | null;
  const trigger = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };
  if (img && !img.complete) {
    img.onload = trigger;
  } else {
    setTimeout(trigger, 120);
  }
}
