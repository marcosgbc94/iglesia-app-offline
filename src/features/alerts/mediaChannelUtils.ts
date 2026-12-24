import { convertFileSrc } from "@tauri-apps/api/core";

export type EphemeralMediaKind = "image" | "video";

export interface EphemeralMediaItem {
  id: string;
  name: string;
  extension: string;
  kind: EphemeralMediaKind;
  url: string;
  /** True when created via URL.createObjectURL (must be revoked on remove/unmount). */
  isObjectUrl: boolean;
}

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"] as const;
export const VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "m4v", "mkv", "avi"] as const;
export const PDF_EXTENSIONS = ["pdf"] as const;

export function isPdfFileName(filePathOrName: string): boolean {
  return /\.pdf$/i.test(filePathOrName.trim());
}

export function detectMediaKindFromName(filePathOrName: string): {
  kind: EphemeralMediaKind;
  extension: string;
  name: string;
} | null {
  const normalized = filePathOrName.replace(/\\/g, "/");
  const name = normalized.split("/").pop()?.trim() || normalized;
  const dotIdx = name.lastIndexOf(".");
  if (dotIdx < 0 || dotIdx === name.length - 1) return null;
  const ext = name.slice(dotIdx + 1).toLowerCase();
  if ((IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return { kind: "image", extension: ext.toUpperCase(), name };
  }
  if ((VIDEO_EXTENSIONS as readonly string[]).includes(ext)) {
    return { kind: "video", extension: ext.toUpperCase(), name };
  }
  return null;
}

export function createMediaItemFromPath(filePath: string): EphemeralMediaItem | null {
  const info = detectMediaKindFromName(filePath);
  if (!info) return null;
  let url = filePath;
  try {
    url = convertFileSrc(filePath);
  } catch {
    url = filePath;
  }
  return {
    id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: info.name,
    extension: info.extension,
    kind: info.kind,
    url,
    isObjectUrl: false,
  };
}

export function createMediaItemFromFile(file: File): EphemeralMediaItem | null {
  const info = detectMediaKindFromName(file.name);
  if (!info) return null;
  return {
    id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: info.name,
    extension: info.extension,
    kind: info.kind,
    url: URL.createObjectURL(file),
    isObjectUrl: true,
  };
}

export function revokeMediaItem(item: EphemeralMediaItem): void {
  if (item.isObjectUrl) {
    try {
      URL.revokeObjectURL(item.url);
    } catch {
      // ignore
    }
  }
}
