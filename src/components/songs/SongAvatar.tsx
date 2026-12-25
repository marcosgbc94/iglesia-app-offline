import React from "react";
import { cn } from "@/lib/utils";

interface SongAvatarProps {
  title: string;
  number?: string | null;
  isMix?: boolean;
  color?: string | null;
  typeName?: string | null;
  size?: "sm" | "md";
  className?: string;
}

const STOP_WORDS = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "en", "a", "al", "tu", "mi", "un", "una"]);

export function extractSongInitials(title: string): string {
  const words = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return "♪";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();

  const meaningful = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
  const pool = meaningful.length >= 2 ? meaningful : words;
  return `${pool[0][0]}${pool[1][0]}`.toUpperCase();
}

/**
 * Returns `#0f172a` (dark) for light hex backgrounds or `#ffffff` (white) for dark/saturated backgrounds
 * using standard perceived luminance (Rec. 601).
 */
export function getContrastingTextColor(hexColor: string): "#ffffff" | "#0f172a" {
  const clean = hexColor.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#ffffff";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0f172a" : "#ffffff";
}

export const SongAvatar: React.FC<SongAvatarProps> = ({
  title,
  color,
  typeName,
  size = "md",
  className,
}) => {
  const label = extractSongInitials(title);

  const sizeClass = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const fontClass = "text-[11px] font-bold tracking-tight";

  const hasColor = Boolean(color && color.trim());
  const resolvedColor = color?.trim() || undefined;
  const fgColor = resolvedColor ? getContrastingTextColor(resolvedColor) : undefined;

  return (
    <span
      title={typeName ? `${typeName} · ${title}` : title}
      style={
        hasColor && resolvedColor
          ? {
              backgroundColor: resolvedColor,
              borderColor: resolvedColor,
              color: fgColor,
            }
          : undefined
      }
      className={cn(
        "rounded-full border flex items-center justify-center shrink-0 select-none tabular-nums leading-none shadow-sm",
        sizeClass,
        fontClass,
        !hasColor && "bg-primary border-primary text-primary-foreground",
        className
      )}
    >
      {label}
    </span>
  );
};
