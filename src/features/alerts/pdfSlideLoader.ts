import * as pdfjsLib from "pdfjs-dist";
import { tCurrent } from "@/i18n";
import type { EphemeralMediaItem } from "@/features/alerts/mediaChannelUtils";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

const MAX_PDF_PAGES = 60;
const TARGET_MAX_WIDTH = 1600;

/**
 * Renders each page of an offline PDF into a crisp JPEG data URL so it can be
 * displayed identically in both the Operator preview and the External Projector
 * Tauri webview without writing temporary files to disk.
 */
export async function renderPdfBytesToSlides(
  bytes: Uint8Array,
  fileName: string
): Promise<{ items: EphemeralMediaItem[]; truncated: boolean; totalPages: number }> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const count = Math.min(totalPages, MAX_PDF_PAGES);
  const items: EphemeralMediaItem[] = [];
  const baseName =
    fileName.replace(/\.pdf$/i, "").trim() || tCurrent("mediaChannel.presentationFallback");

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  try {
    for (let pageNum = 1; pageNum <= count; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2.2, Math.max(1, TARGET_MAX_WIDTH / Math.max(1, baseViewport.width)));
      const viewport = page.getViewport({ scale });

      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        }).promise;
      }

      const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      items.push({
        id: `pdf-${Date.now()}-${pageNum}-${Math.random().toString(36).slice(2, 7)}`,
        name: `${baseName} (${pageNum}/${totalPages})`,
        extension: "PDF",
        kind: "image",
        url: dataUrl,
        isObjectUrl: false,
      });
      page.cleanup();
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    await loadingTask.destroy();
  }

  return {
    items,
    truncated: totalPages > MAX_PDF_PAGES,
    totalPages,
  };
}
