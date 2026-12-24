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

  return (
    <span
      title={typeName ? `${typeName} · ${title}` : title}
      style={
        hasColor
          ? {
              backgroundColor: `${resolvedColor}22`,
              borderColor: `${resolvedColor}55`,
              color: resolvedColor,
            }
          : undefined
      }
      className={cn(
        "rounded-full border flex items-center justify-center shrink-0 select-none tabular-nums leading-none",
        sizeClass,
        fontClass,
        !hasColor && "bg-primary/15 border-primary/30 text-primary",
        className
      )}
    >
      {label}
    </span>
  );
};
