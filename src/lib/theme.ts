import type { LiveBarStyleId } from "@/types/models";

export interface LiveBarStyle {
  id: LiveBarStyleId;
  label: string;
  swatchClass: string;
  barClass: string;
}

export const LIVE_BAR_STYLES: LiveBarStyle[] = [
  {
    id: "blue_glass",
    label: "Azul Espejo",
    swatchClass: "bg-gradient-to-r from-sky-600 to-blue-700",
    barClass:
      "bg-gradient-to-r from-sky-700/90 via-blue-700/90 to-indigo-800/90 backdrop-blur-xl border-t border-white/25 text-white shadow-[0_-6px_28px_rgba(3,105,161,0.28)]",
  },
  {
    id: "dark_glass",
    label: "Obsidiana Espejo",
    swatchClass: "bg-gradient-to-r from-slate-800 to-slate-950",
    barClass:
      "bg-slate-950/90 backdrop-blur-xl border-t border-white/15 text-white shadow-[0_-6px_28px_rgba(0,0,0,0.45)]",
  },
  {
    id: "violet_glass",
    label: "Violeta Espejo",
    swatchClass: "bg-gradient-to-r from-violet-600 to-indigo-700",
    barClass:
      "bg-gradient-to-r from-violet-700/90 via-purple-700/90 to-indigo-800/90 backdrop-blur-xl border-t border-white/25 text-white shadow-[0_-6px_28px_rgba(109,40,217,0.28)]",
  },
  {
    id: "emerald_glass",
    label: "Esmeralda Espejo",
    swatchClass: "bg-gradient-to-r from-emerald-600 to-teal-700",
    barClass:
      "bg-gradient-to-r from-emerald-700/90 via-teal-700/90 to-cyan-800/90 backdrop-blur-xl border-t border-white/25 text-white shadow-[0_-6px_28px_rgba(4,120,87,0.28)]",
  },
  {
    id: "amber_glass",
    label: "Ámbar Espejo",
    swatchClass: "bg-gradient-to-r from-amber-500 to-orange-600",
    barClass:
      "bg-gradient-to-r from-amber-600/90 via-orange-600/90 to-amber-700/95 backdrop-blur-xl border-t border-white/25 text-white shadow-[0_-6px_28px_rgba(180,83,9,0.28)]",
  },
  {
    id: "accent_glass",
    label: "Color de Énfasis",
    swatchClass: "bg-primary",
    barClass:
      "bg-primary/90 backdrop-blur-xl border-t border-white/25 text-white shadow-[0_-6px_24px_rgba(0,0,0,0.22)]",
  },
];

export function resolveLiveBarStyle(styleId?: string | null): LiveBarStyle {
  return LIVE_BAR_STYLES.find((s) => s.id === styleId) ?? LIVE_BAR_STYLES[0];
}

export type AccentPaletteId = "blue" | "violet" | "emerald" | "amber" | "rose" | "indigo";

export interface AccentPalette {
  id: AccentPaletteId;
  label: string;
  swatchHex: string;
  lightPrimary: string;
  darkPrimary: string;
}

/**
 * Single source of truth for all primary/accent theme palettes.
 * Adding a new accent theme here automatically styles buttons, switches,
 * badges, active sidebar items, focus rings, and soft tints across the app.
 */
export const ACCENT_PALETTES: AccentPalette[] = [
  {
    id: "blue",
    label: "Azul Himnario",
    swatchHex: "#0070d2",
    lightPrimary: "208 100% 41%",
    darkPrimary: "208 96% 56%",
  },
  {
    id: "violet",
    label: "Violeta",
    swatchHex: "#7c3aed",
    lightPrimary: "262 83% 58%",
    darkPrimary: "263 85% 66%",
  },
  {
    id: "indigo",
    label: "Índigo",
    swatchHex: "#4f46e5",
    lightPrimary: "239 84% 60%",
    darkPrimary: "239 88% 68%",
  },
  {
    id: "emerald",
    label: "Esmeralda",
    swatchHex: "#10b981",
    lightPrimary: "160 84% 39%",
    darkPrimary: "160 78% 48%",
  },
  {
    id: "amber",
    label: "Ámbar",
    swatchHex: "#f59e0b",
    lightPrimary: "38 92% 48%",
    darkPrimary: "38 92% 55%",
  },
  {
    id: "rose",
    label: "Rosa",
    swatchHex: "#e11d48",
    lightPrimary: "347 77% 50%",
    darkPrimary: "347 82% 60%",
  },
];

const STORAGE_KEY = "himnario.accentPalette";

export function getSavedAccentPalette(): AccentPaletteId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) as AccentPaletteId | null;
    if (raw && ACCENT_PALETTES.some((p) => p.id === raw)) {
      return raw;
    }
  } catch {}
  return "blue";
}

export function applyAccentPalette(id: AccentPaletteId): void {
  const palette = ACCENT_PALETTES.find((p) => p.id === id) ?? ACCENT_PALETTES[0];
  const root = document.documentElement;
  root.dataset.accent = palette.id;
  root.style.setProperty("--accent-primary-light", palette.lightPrimary);
  root.style.setProperty("--accent-primary-dark", palette.darkPrimary);
  try {
    localStorage.setItem(STORAGE_KEY, palette.id);
  } catch {}
}
