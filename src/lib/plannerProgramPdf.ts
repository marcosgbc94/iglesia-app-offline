import { buildSinglePageJpegPdf } from "@/lib/schedulePosterPdf";

export interface PlannerProgramBlockItem {
  heading: string;
  people: string[];
  notes?: string | null;
}

export interface PlannerProgramOptions {
  churchName: string;
  eventTitle: string;
  eventTypeLabel: string;
  dateLabel?: string | null;
  timeLabel?: string | null;
  address?: string | null;
  coordinator?: string | null;
  setlistName?: string | null;
  setlistSongs?: string[];
  notes?: string | null;
  blocks: PlannerProgramBlockItem[];
  labels: {
    programSubtitle: string;
    coordinator: string;
    address: string;
    setlist: string;
    team: string;
    notes: string;
    unassigned: string;
  };
}

function wrapLines(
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
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length >= maxLines) break;
    if (current) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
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

export function renderPlannerProgramCanvas(opts: PlannerProgramOptions): HTMLCanvasElement {
  // Crisp A4 150 DPI print-friendly light program sheet
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // White paper background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent bar
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(0, 0, W, 16);

  const marginX = 88;
  const contentW = W - marginX * 2;
  let y = 74;

  // Church name & program subtitle
  ctx.textAlign = "left";
  ctx.fillStyle = "#1d4ed8";
  ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(opts.churchName.toUpperCase(), marginX, y, contentW);
  y += 46;

  // Event Title + Type pill
  ctx.fillStyle = "#0f172a";
  ctx.font = '800 44px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(opts.eventTitle, marginX, y, contentW - 220);

  // Type badge on right
  ctx.font = '700 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const badgeText = opts.eventTypeLabel.toUpperCase();
  const badgeW = Math.min(240, ctx.measureText(badgeText).width + 36);
  ctx.fillStyle = "#eff6ff";
  drawRoundedRect(ctx, W - marginX - badgeW, y - 32, badgeW, 38, 19);
  ctx.fill();
  ctx.strokeStyle = "#bfdbfe";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#1d4ed8";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, W - marginX - badgeW / 2, y - 7, badgeW - 20);

  y += 22;
  ctx.textAlign = "left";
  ctx.fillStyle = "#64748b";
  ctx.font = '500 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const metaLine = [opts.dateLabel, opts.timeLabel].filter(Boolean).join("  ·  ");
  if (metaLine) {
    y += 20;
    ctx.fillText(metaLine, marginX, y, contentW);
  }

  y += 24;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, y);
  ctx.lineTo(W - marginX, y);
  ctx.stroke();
  y += 32;

  // Key metadata card (Coordinator, Address, Setlist)
  const metaRows: { label: string; value: string }[] = [];
  if (opts.coordinator) metaRows.push({ label: opts.labels.coordinator, value: opts.coordinator });
  if (opts.address) metaRows.push({ label: opts.labels.address, value: opts.address });
  if (opts.setlistName) metaRows.push({ label: opts.labels.setlist, value: opts.setlistName });

  if (metaRows.length > 0) {
    const cardH = 26 + metaRows.length * 38;
    ctx.fillStyle = "#f8fafc";
    drawRoundedRect(ctx, marginX, y, contentW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    let my = y + 36;
    for (const row of metaRows) {
      ctx.fillStyle = "#64748b";
      ctx.font = '700 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(`${row.label}:`, marginX + 24, my);
      const labelW = ctx.measureText(`${row.label}: `).width;
      ctx.fillStyle = "#0f172a";
      ctx.font = '600 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(row.value, marginX + 24 + labelW + 4, my, contentW - labelW - 56);
      my += 38;
    }
    y += cardH + 30;
  }

  // Team / Role Blocks
  if (opts.blocks.length > 0) {
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(opts.labels.team.toUpperCase(), marginX, y);
    y += 22;

    const maxBodyY = H - 180;
    for (const block of opts.blocks) {
      const peopleStr =
        block.people.length > 0 ? block.people.join(", ") : opts.labels.unassigned;
      ctx.font = '500 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      const peopleLines = wrapLines(ctx, peopleStr, contentW - 48, 3);
      ctx.font = 'italic 400 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      const noteLines = block.notes ? wrapLines(ctx, block.notes, contentW - 48, 2) : [];

      const boxH = 48 + peopleLines.length * 28 + (noteLines.length > 0 ? noteLines.length * 24 + 8 : 0) + 14;
      if (y + boxH > maxBodyY) break;

      ctx.fillStyle = "#ffffff";
      drawRoundedRect(ctx, marginX, y, contentW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Left accent stripe
      ctx.fillStyle = "#1d4ed8";
      drawRoundedRect(ctx, marginX, y, 8, boxH, 4);
      ctx.fill();

      ctx.fillStyle = "#1e293b";
      ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(block.heading, marginX + 26, y + 34, contentW - 48);

      let by = y + 66;
      ctx.fillStyle = block.people.length > 0 ? "#334155" : "#94a3b8";
      ctx.font = '500 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      for (const line of peopleLines) {
        ctx.fillText(line, marginX + 26, by, contentW - 48);
        by += 28;
      }
      if (noteLines.length > 0) {
        by += 4;
        ctx.fillStyle = "#64748b";
        ctx.font = 'italic 400 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        for (const line of noteLines) {
          ctx.fillText(line, marginX + 26, by, contentW - 48);
          by += 24;
        }
      }

      y += boxH + 14;
    }
  }

  // General notes at bottom if space permits
  if (opts.notes && y < H - 140) {
    y += 12;
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(opts.labels.notes.toUpperCase(), marginX, y);
    y += 28;

    ctx.fillStyle = "#334155";
    ctx.font = '400 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const noteLines = wrapLines(ctx, opts.notes, contentW, 5);
    for (const line of noteLines) {
      if (y > H - 70) break;
      ctx.fillText(line, marginX, y, contentW);
      y += 28;
    }
  }

  // Footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 16px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(`${opts.churchName} · ${opts.labels.programSubtitle}`, W / 2, H - 36);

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

export function exportPlannerProgramPdfBytes(opts: PlannerProgramOptions): Uint8Array {
  const canvas = renderPlannerProgramCanvas(opts);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64 = dataUrl.split(",")[1] ?? "";
  return buildSinglePageJpegPdf(base64ToUint8Array(base64), canvas.width, canvas.height, "a4");
}

export function printPlannerProgram(opts: PlannerProgramOptions): void {
  const canvas = renderPlannerProgramCanvas(opts);
  const dataUrl = canvas.toDataURL("image/png");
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
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #fff; }
  img { display: block; width: 100vw; height: 100vh; object-fit: contain; }
</style>
</head>
<body>
  <img id="program" src="${dataUrl}" />
</body>
</html>`);
  doc.close();

  const img = doc.getElementById("program") as HTMLImageElement | null;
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
