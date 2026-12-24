import type { LiveBarStyleId } from "@/types/models";

export interface LiveBarStyle {
  id: LiveBarStyleId;
  label: string;
  swatchClass: string;
  barClass: string;
  solidBarClass: string;
}

export const LIVE_BAR_STYLES: LiveBarStyle[] = [
  {
    id: "blue_glass",
    label: "Azul",
    swatchClass: "bg-gradient-to-r from-sky-600 to-blue-700",
    barClass:
      "bg-gradient-to-r from-sky-700/75 via-blue-700/75 to-indigo-800/75 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/30 text-white shadow-[0_-8px_32px_rgba(3,105,161,0.32),inset_0_1px_0_rgba(255,255,255,0.28)]",
    solidBarClass:
      "bg-gradient-to-r from-sky-700 via-blue-700 to-indigo-800 border-t border-sky-500/30 text-white shadow-sm",
  },
  {
    id: "dark_glass",
    label: "Obsidiana",
    swatchClass: "bg-gradient-to-r from-slate-800 to-slate-950",
    barClass:
      "bg-slate-950/75 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/20 text-white shadow-[0_-8px_32px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)]",
    solidBarClass:
      "bg-slate-950 border-t border-slate-800 text-white shadow-sm",
  },
  {
    id: "violet_glass",
    label: "Violeta",
    swatchClass: "bg-gradient-to-r from-violet-600 to-indigo-700",
    barClass:
      "bg-gradient-to-r from-violet-700/75 via-purple-700/75 to-indigo-800/75 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/30 text-white shadow-[0_-8px_32px_rgba(109,40,217,0.32),inset_0_1px_0_rgba(255,255,255,0.28)]",
    solidBarClass:
      "bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-800 border-t border-violet-500/30 text-white shadow-sm",
  },
  {
    id: "emerald_glass",
    label: "Esmeralda",
    swatchClass: "bg-gradient-to-r from-emerald-600 to-teal-700",
    barClass:
      "bg-gradient-to-r from-emerald-700/75 via-teal-700/75 to-cyan-800/75 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/30 text-white shadow-[0_-8px_32px_rgba(4,120,87,0.32),inset_0_1px_0_rgba(255,255,255,0.28)]",
    solidBarClass:
      "bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-800 border-t border-emerald-500/30 text-white shadow-sm",
  },
  {
    id: "amber_glass",
    label: "Ámbar",
    swatchClass: "bg-gradient-to-r from-amber-500 to-orange-600",
    barClass:
      "bg-gradient-to-r from-amber-600/75 via-orange-600/75 to-amber-700/80 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/30 text-white shadow-[0_-8px_32px_rgba(180,83,9,0.32),inset_0_1px_0_rgba(255,255,255,0.28)]",
    solidBarClass:
      "bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 border-t border-amber-400/30 text-white shadow-sm",
  },
  {
    id: "accent_glass",
    label: "Color de Énfasis",
    swatchClass: "bg-primary",
    barClass:
      "bg-primary/75 backdrop-blur-2xl backdrop-saturate-150 border-t border-white/30 text-primary-foreground shadow-[0_-8px_30px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.28)]",
    solidBarClass:
      "bg-primary border-t border-black/10 text-primary-foreground shadow-sm",
  },
];

const LIVE_BAR_GLASS_STORAGE_KEY = "himnario.liveBarGlass";
const CARD_GRADIENTS_STORAGE_KEY = "himnario.cardGradients";
const NAV_SOLID_STORAGE_KEY = "himnario.navSolidBackground";
const SLIDE_TRANSITION_STORAGE_KEY = "himnario.slideTransition";

export type SlideTransitionId = "fade" | "slide-up" | "zoom" | "blur" | "none";

export const SLIDE_TRANSITION_OPTIONS: {
  id: SlideTransitionId;
  label: string;
  description: string;
}[] = [
  { id: "fade", label: "Fundido suave", description: "Aparición gradual limpia (predeterminado)" },
  { id: "slide-up", label: "Deslizar arriba", description: "Desplazamiento vertical sutil" },
  { id: "zoom", label: "Zoom suave", description: "Acercamiento ligero al cambiar" },
  { id: "blur", label: "Desenfoque", description: "Transición etérea con desenfoque" },
  { id: "none", label: "Instantáneo", description: "Sin animación (máximo rendimiento)" },
];

export function getSavedSlideTransition(): SlideTransitionId {
  try {
    const raw = localStorage.getItem(SLIDE_TRANSITION_STORAGE_KEY) as SlideTransitionId | null;
    if (raw && SLIDE_TRANSITION_OPTIONS.some((o) => o.id === raw)) {
      return raw;
    }
  } catch {}
  return "fade";
}

export function saveSlideTransition(style: SlideTransitionId): void {
  try {
    localStorage.setItem(SLIDE_TRANSITION_STORAGE_KEY, style);
  } catch {}
}

export function getSavedLiveBarGlass(): boolean {
  try {
    const raw = localStorage.getItem(LIVE_BAR_GLASS_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveLiveBarGlass(enabled: boolean): void {
  try {
    localStorage.setItem(LIVE_BAR_GLASS_STORAGE_KEY, String(enabled));
  } catch {}
  window.dispatchEvent(new CustomEvent("himnario:live-bar-glass-changed", { detail: enabled }));
}

export function getSavedNavSolidBackground(): boolean {
  try {
    const raw = localStorage.getItem(NAV_SOLID_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveNavSolidBackground(enabled: boolean): void {
  try {
    localStorage.setItem(NAV_SOLID_STORAGE_KEY, String(enabled));
  } catch {}
  window.dispatchEvent(new CustomEvent("himnario:nav-solid-changed", { detail: enabled }));
}

export function getSavedCardGradients(): boolean {
  try {
    const raw = localStorage.getItem(CARD_GRADIENTS_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function applyCardGradients(enabled: boolean): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("no-card-gradients", !enabled);
  }
  try {
    localStorage.setItem(CARD_GRADIENTS_STORAGE_KEY, String(enabled));
  } catch {}
}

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
  lightForeground: string;
  darkForeground: string;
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
    darkPrimary: "208 92% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "violet",
    label: "Violeta",
    swatchHex: "#7c3aed",
    lightPrimary: "262 83% 58%",
    darkPrimary: "263 82% 62%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "indigo",
    label: "Índigo",
    swatchHex: "#4f46e5",
    lightPrimary: "239 84% 60%",
    darkPrimary: "239 82% 64%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "emerald",
    label: "Esmeralda",
    swatchHex: "#10b981",
    lightPrimary: "160 84% 39%",
    darkPrimary: "160 78% 48%",
    lightForeground: "222 47% 9%",
    darkForeground: "222 47% 9%",
  },
  {
    id: "amber",
    label: "Ámbar",
    swatchHex: "#f59e0b",
    lightPrimary: "38 92% 48%",
    darkPrimary: "38 95% 55%",
    lightForeground: "222 47% 9%",
    darkForeground: "222 47% 9%",
  },
  {
    id: "rose",
    label: "Rosa",
    swatchHex: "#e11d48",
    lightPrimary: "347 77% 50%",
    darkPrimary: "347 80% 58%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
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
  root.style.setProperty("--accent-primary-fg-light", palette.lightForeground);
  root.style.setProperty("--accent-primary-fg-dark", palette.darkForeground);
  try {
    localStorage.setItem(STORAGE_KEY, palette.id);
  } catch {}
}
