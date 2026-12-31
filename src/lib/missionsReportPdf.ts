import { buildSinglePageJpegPdf } from "@/lib/schedulePosterPdf";

export interface CurrencyTotalRow {
  currency: string;
  totalFormatted: string;
  cashFormatted?: string | null;
  transferFormatted?: string | null;
  count: number;
}

export interface MissionGroupSummaryRow {
  label: string;
  sublabel?: string | null;
  count: number;
  totalsText: string;
}

export interface MissionsReportOptions {
  churchName: string;
  title: string;
  periodLabel: string;
  recipientLabel: string;
  generatedAtLabel: string;
  onlySentLabel?: string | null;
  totalDonationCount: number;
  currencyTotals: CurrencyTotalRow[];
  byRecipient: MissionGroupSummaryRow[];
  byMonth: MissionGroupSummaryRow[];
  goodsSummary?: { label: string; count: number }[];
  labels: {
    grandTotal: string;
    cash: string;
    transfer: string;
    byRecipient: string;
    byMonth: string;
    goodsSummary: string;
    colCount: string;
    colTotal: string;
    footer: string;
  };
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

export function renderMissionsReportCanvas(opts: MissionsReportOptions): HTMLCanvasElement {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  ctx.fillStyle = "#059669";
  ctx.fillRect(0, 0, W, 14);

  const marginX = 84;
  const contentW = W - marginX * 2;
  let y = 70;

  ctx.textAlign = "left";
  ctx.fillStyle = "#059669";
  ctx.font = '700 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(opts.churchName.toUpperCase(), marginX, y, contentW);
  y += 42;

  ctx.fillStyle = "#0f172a";
  ctx.font = '800 38px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(opts.title, marginX, y, contentW);
  y += 32;

  ctx.fillStyle = "#64748b";
  ctx.font = '500 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const metaParts = [opts.periodLabel, opts.recipientLabel, opts.onlySentLabel].filter(Boolean);
  ctx.fillText(metaParts.join("  ·  "), marginX, y, contentW);
  y += 24;

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, y);
  ctx.lineTo(W - marginX, y);
  ctx.stroke();
  y += 28;

  // Grand Totals Card
  const gtHeight = Math.max(104, 48 + opts.currencyTotals.length * 42 + 16);
  ctx.fillStyle = "#ecfdf5";
  drawRoundedRect(ctx, marginX, y, contentW, gtHeight, 16);
  ctx.fill();
  ctx.strokeStyle = "#a7f3d0";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#047857";
  ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(
    `${opts.labels.grandTotal.toUpperCase()} (${opts.totalDonationCount})`,
    marginX + 24,
    y + 34
  );

  let gy = y + 72;
  for (const ct of opts.currencyTotals) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#064e3b";
    ctx.font = '800 28px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(ct.totalFormatted, marginX + 24, gy, contentW * 0.45);

    const splits: string[] = [];
    if (ct.transferFormatted) splits.push(`${opts.labels.transfer}: ${ct.transferFormatted}`);
    if (ct.cashFormatted) splits.push(`${opts.labels.cash}: ${ct.cashFormatted}`);
    if (splits.length > 0) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#065f46";
      ctx.font = '500 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(splits.join("   |   "), W - marginX - 24, gy - 2, contentW * 0.52);
    }
    gy += 42;
  }

  y += gtHeight + 34;

  const drawTableSection = (
    heading: string,
    rows: MissionGroupSummaryRow[],
    maxY: number
  ) => {
    if (rows.length === 0 || y + 90 > maxY) return;

    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(heading.toUpperCase(), marginX, y);
    y += 18;

    const rowH = 42;
    const headerH = 38;
    const maxRows = Math.max(1, Math.floor((maxY - y - headerH - 20) / rowH));
    const visibleRows = rows.slice(0, maxRows);
    const boxH = headerH + visibleRows.length * rowH;

    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, marginX, y, contentW, boxH, 14);
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header bar
    ctx.fillStyle = "#f8fafc";
    drawRoundedRect(ctx, marginX + 1, y + 1, contentW - 2, headerH, 13);
    ctx.fill();

    ctx.fillStyle = "#64748b";
    ctx.font = '700 16px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(heading, marginX + 20, y + 25);
    ctx.textAlign = "center";
    ctx.fillText(opts.labels.colCount, marginX + contentW * 0.58, y + 25);
    ctx.textAlign = "right";
    ctx.fillText(opts.labels.colTotal, W - marginX - 20, y + 25);

    let ry = y + headerH;
    for (const row of visibleRows) {
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(marginX, ry);
      ctx.lineTo(W - marginX, ry);
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = "#0f172a";
      ctx.font = '600 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      const labelText = row.sublabel ? `${row.label} (${row.sublabel})` : row.label;
      ctx.fillText(labelText, marginX + 20, ry + 27, contentW * 0.5);

      ctx.textAlign = "center";
      ctx.fillStyle = "#475569";
      ctx.font = '600 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(String(row.count), marginX + contentW * 0.58, ry + 27);

      ctx.textAlign = "right";
      ctx.fillStyle = "#047857";
      ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(row.totalsText, W - marginX - 20, ry + 27, contentW * 0.36);

      ry += rowH;
    }

    y += boxH + 30;
  };

  drawTableSection(opts.labels.byRecipient, opts.byRecipient, H - 520);
  drawTableSection(opts.labels.byMonth, opts.byMonth, H - 170);

  if (opts.goodsSummary && opts.goodsSummary.length > 0 && y < H - 110) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(opts.labels.goodsSummary.toUpperCase(), marginX, y);
    y += 16;

    const pillText = opts.goodsSummary.map((g) => `${g.label}: ${g.count}`).join("   ·   ");
    ctx.fillStyle = "#fffbeb";
    drawRoundedRect(ctx, marginX, y, contentW, 52, 12);
    ctx.fill();
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#92400e";
    ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(pillText, marginX + 22, y + 32, contentW - 44);
  }

  // Footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 15px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(`${opts.churchName} · ${opts.labels.footer} · ${opts.generatedAtLabel}`, W / 2, H - 34);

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

export function exportMissionsReportPdfBytes(opts: MissionsReportOptions): Uint8Array {
  const canvas = renderMissionsReportCanvas(opts);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64 = dataUrl.split(",")[1] ?? "";
  return buildSinglePageJpegPdf(base64ToUint8Array(base64), canvas.width, canvas.height, "a4");
}

export function printMissionsReport(opts: MissionsReportOptions): void {
  const canvas = renderMissionsReportCanvas(opts);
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
  <img id="missions-report" src="${dataUrl}" />
</body>
</html>`);
  doc.close();

  const img = doc.getElementById("missions-report") as HTMLImageElement | null;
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
