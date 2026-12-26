import type { LiveBarStyleId } from "@/types/models";
import type { TranslationKey } from "@/i18n";

export interface LiveBarStyle {
  id: LiveBarStyleId;
  labelKey: TranslationKey;
  category: "classic" | "gradient";
  swatchClass: string;
  barClass: string;
  solidBarClass: string;
}

export const LIVE_BAR_STYLES: LiveBarStyle[] = [
  // Clásicos (colores sólidos, sin degradado)
  {
    id: "blue_glass",
    labelKey: "theme.liveBar_blue_glass",
    category: "classic",
    swatchClass: "bg-blue-600",
    barClass:
      "bg-blue-700/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(29,78,216,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-blue-700 border-t border-blue-500/30 text-white shadow-sm",
  },
  {
    id: "dark_glass",
    labelKey: "theme.liveBar_dark_glass",
    category: "classic",
    swatchClass: "bg-slate-900",
    barClass:
      "bg-slate-950/85 backdrop-blur-xl backdrop-saturate-150 border-t border-white/20 text-white shadow-[0_-8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]",
    solidBarClass:
      "bg-slate-950 border-t border-slate-800 text-white shadow-sm",
  },
  {
    id: "violet_glass",
    labelKey: "theme.liveBar_violet_glass",
    category: "classic",
    swatchClass: "bg-violet-600",
    barClass:
      "bg-violet-700/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(109,40,217,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-violet-700 border-t border-violet-500/30 text-white shadow-sm",
  },
  {
    id: "emerald_glass",
    labelKey: "theme.liveBar_emerald_glass",
    category: "classic",
    swatchClass: "bg-emerald-600",
    barClass:
      "bg-emerald-700/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(4,120,87,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-emerald-700 border-t border-emerald-500/30 text-white shadow-sm",
  },
  {
    id: "amber_glass",
    labelKey: "theme.liveBar_amber_glass",
    category: "classic",
    swatchClass: "bg-amber-600",
    barClass:
      "bg-amber-600/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(180,83,9,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-amber-600 border-t border-amber-400/30 text-white shadow-sm",
  },
  {
    id: "accent_glass",
    labelKey: "theme.liveBar_accent_glass",
    category: "classic",
    swatchClass: "bg-primary",
    barClass:
      "bg-primary/80 live-bar-accent-glass backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-primary-foreground shadow-[0_-8px_30px_rgba(0,0,0,0.24),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-primary live-bar-accent-solid border-t border-black/15 text-primary-foreground shadow-sm",
  },

  // Degradados (CSS puro, sin carga extra de GPU/CPU)
  {
    id: "aurora_gradient",
    labelKey: "theme.liveBar_aurora_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-indigo-600 via-purple-600 to-teal-500",
    barClass:
      "bg-gradient-to-r from-indigo-600/75 via-purple-600/75 to-teal-600/75 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(79,70,229,0.30),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-gradient-to-r from-indigo-700 via-purple-700 to-teal-600 border-t border-white/15 text-white shadow-sm",
  },
  {
    id: "sunset_gradient",
    labelKey: "theme.liveBar_sunset_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500",
    barClass:
      "bg-gradient-to-r from-rose-600/75 via-orange-600/75 to-amber-600/75 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(225,29,72,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-gradient-to-r from-rose-700 via-orange-600 to-amber-600 border-t border-white/15 text-white shadow-sm",
  },
  {
    id: "ocean_gradient",
    labelKey: "theme.liveBar_ocean_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-700",
    barClass:
      "bg-gradient-to-r from-cyan-600/75 via-blue-700/75 to-indigo-800/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(8,145,178,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-gradient-to-r from-cyan-700 via-blue-700 to-indigo-800 border-t border-white/15 text-white shadow-sm",
  },
  {
    id: "royal_gradient",
    labelKey: "theme.liveBar_royal_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-fuchsia-700 via-violet-700 to-slate-900",
    barClass:
      "bg-gradient-to-r from-fuchsia-700/75 via-violet-800/80 to-slate-950/85 backdrop-blur-xl backdrop-saturate-150 border-t border-white/20 text-white shadow-[0_-8px_32px_rgba(126,34,206,0.32),inset_0_1px_0_rgba(255,255,255,0.25)]",
    solidBarClass:
      "bg-gradient-to-r from-fuchsia-800 via-violet-800 to-slate-950 border-t border-white/15 text-white shadow-sm",
  },
  {
    id: "dawn_gradient",
    labelKey: "theme.liveBar_dawn_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-600",
    barClass:
      "bg-gradient-to-r from-sky-600/75 via-indigo-600/75 to-fuchsia-600/75 backdrop-blur-xl backdrop-saturate-150 border-t border-white/25 text-white shadow-[0_-8px_32px_rgba(99,102,241,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]",
    solidBarClass:
      "bg-gradient-to-r from-sky-600 via-indigo-600 to-fuchsia-700 border-t border-white/15 text-white shadow-sm",
  },
  {
    id: "crimson_night_gradient",
    labelKey: "theme.liveBar_crimson_night_gradient",
    category: "gradient",
    swatchClass: "bg-gradient-to-r from-slate-900 via-rose-800 to-red-600",
    barClass:
      "bg-gradient-to-r from-slate-900/85 via-rose-900/80 to-red-700/80 backdrop-blur-xl backdrop-saturate-150 border-t border-white/20 text-white shadow-[0_-8px_32px_rgba(159,18,57,0.32),inset_0_1px_0_rgba(255,255,255,0.22)]",
    solidBarClass:
      "bg-gradient-to-r from-slate-950 via-rose-900 to-red-800 border-t border-white/15 text-white shadow-sm",
  },
];

const LIVE_BAR_GLASS_STORAGE_KEY = "himnario.liveBarGlass";
const LIVE_BAR_DOCK_STORAGE_KEY = "himnario.liveBarDock";
const CARD_GRADIENTS_STORAGE_KEY = "himnario.cardGradients";
const CARD_GRADIENTS_CHURCH_KEY = "himnario.cardGradients.churchDefault";
const VISOR_AMBIENT_GLOW_STORAGE_KEY = "himnario.visorAmbientGlow";
const NAV_SOLID_STORAGE_KEY = "himnario.navSolidBackground";
const SLIDE_TRANSITION_STORAGE_KEY = "himnario.slideTransition";
const LOW_POWER_MODE_STORAGE_KEY = "himnario.lowPowerMode";

export type SlideTransitionId = "fade" | "slide-up" | "zoom" | "blur" | "none";

export const SLIDE_TRANSITION_OPTIONS: {
  id: SlideTransitionId;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
}[] = [
  { id: "fade", labelKey: "theme.transition_fade_label", descriptionKey: "theme.transition_fade_desc" },
  { id: "slide-up", labelKey: "theme.transition_slide_up_label", descriptionKey: "theme.transition_slide_up_desc" },
  { id: "zoom", labelKey: "theme.transition_zoom_label", descriptionKey: "theme.transition_zoom_desc" },
  { id: "blur", labelKey: "theme.transition_blur_label", descriptionKey: "theme.transition_blur_desc" },
  { id: "none", labelKey: "theme.transition_none_label", descriptionKey: "theme.transition_none_desc" },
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

export function getSavedLowPowerMode(): boolean {
  try {
    return localStorage.getItem(LOW_POWER_MODE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function applyLowPowerMode(enabled: boolean): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("low-power", enabled);
  }
  try {
    localStorage.setItem(LOW_POWER_MODE_STORAGE_KEY, String(enabled));
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("himnario:low-power-changed", { detail: enabled }));
  }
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

export function getSavedLiveBarDock(): boolean {
  try {
    return localStorage.getItem(LIVE_BAR_DOCK_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveLiveBarDock(enabled: boolean): void {
  try {
    localStorage.setItem(LIVE_BAR_DOCK_STORAGE_KEY, String(enabled));
  } catch {}
  window.dispatchEvent(new CustomEvent("himnario:live-bar-dock-changed", { detail: enabled }));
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

export function getSavedVisorAmbientGlow(): boolean {
  try {
    const raw = localStorage.getItem(VISOR_AMBIENT_GLOW_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveVisorAmbientGlow(enabled: boolean): void {
  try {
    localStorage.setItem(VISOR_AMBIENT_GLOW_STORAGE_KEY, String(enabled));
  } catch {}
  window.dispatchEvent(new CustomEvent("himnario:visor-ambient-glow-changed", { detail: enabled }));
}

export function getSavedCardGradients(userUuid?: string | null): boolean {
  try {
    if (userUuid) {
      const perUser = localStorage.getItem(`${CARD_GRADIENTS_STORAGE_KEY}.user.${userUuid}`);
      if (perUser !== null) return perUser === "true";
    }
    const church = localStorage.getItem(CARD_GRADIENTS_CHURCH_KEY);
    if (church !== null) return church === "true";
    const raw = localStorage.getItem(CARD_GRADIENTS_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function getChurchDefaultCardGradients(): boolean {
  try {
    const church = localStorage.getItem(CARD_GRADIENTS_CHURCH_KEY);
    return church === null ? true : church === "true";
  } catch {
    return true;
  }
}

export function saveChurchDefaultCardGradients(enabled: boolean): void {
  try {
    localStorage.setItem(CARD_GRADIENTS_CHURCH_KEY, String(enabled));
  } catch {}
}

export function applyCardGradients(enabled: boolean, userUuid?: string | null): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("no-card-gradients", !enabled);
  }
  try {
    if (userUuid) {
      localStorage.setItem(`${CARD_GRADIENTS_STORAGE_KEY}.user.${userUuid}`, String(enabled));
    } else {
      localStorage.setItem(CARD_GRADIENTS_STORAGE_KEY, String(enabled));
    }
  } catch {}
}

export function resolveLiveBarStyle(styleId?: string | null): LiveBarStyle {
  return LIVE_BAR_STYLES.find((s) => s.id === styleId) ?? LIVE_BAR_STYLES[0];
}

export type AccentPaletteId =
  | "blue"
  | "indigo"
  | "violet"
  | "cyan"
  | "emerald"
  | "amber"
  | "rose"
  | "slate"
  | "grad_aurora"
  | "grad_sunset"
  | "grad_ocean"
  | "grad_royal"
  | "grad_dawn"
  | "grad_crimson";

export interface AccentPalette {
  id: AccentPaletteId;
  labelKey: TranslationKey;
  category: "solid" | "gradient";
  swatchHex: string;
  gradientCss?: string;
  gradientGlassCss?: string;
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
  // Sólidos
  {
    id: "blue",
    labelKey: "theme.accent_blue",
    category: "solid",
    swatchHex: "#0070d2",
    lightPrimary: "208 100% 41%",
    darkPrimary: "208 92% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "indigo",
    labelKey: "theme.accent_indigo",
    category: "solid",
    swatchHex: "#4f46e5",
    lightPrimary: "239 84% 60%",
    darkPrimary: "239 82% 64%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "violet",
    labelKey: "theme.accent_violet",
    category: "solid",
    swatchHex: "#7c3aed",
    lightPrimary: "262 83% 58%",
    darkPrimary: "263 82% 62%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "cyan",
    labelKey: "theme.accent_cyan",
    category: "solid",
    swatchHex: "#0891b2",
    lightPrimary: "192 91% 36%",
    darkPrimary: "192 84% 48%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "emerald",
    labelKey: "theme.accent_emerald",
    category: "solid",
    swatchHex: "#10b981",
    lightPrimary: "160 84% 39%",
    darkPrimary: "160 78% 48%",
    lightForeground: "222 47% 9%",
    darkForeground: "222 47% 9%",
  },
  {
    id: "amber",
    labelKey: "theme.accent_amber",
    category: "solid",
    swatchHex: "#f59e0b",
    lightPrimary: "38 92% 48%",
    darkPrimary: "38 95% 55%",
    lightForeground: "222 47% 9%",
    darkForeground: "222 47% 9%",
  },
  {
    id: "rose",
    labelKey: "theme.accent_rose",
    category: "solid",
    swatchHex: "#e11d48",
    lightPrimary: "347 77% 50%",
    darkPrimary: "347 80% 58%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "slate",
    labelKey: "theme.accent_slate",
    category: "solid",
    swatchHex: "#475569",
    lightPrimary: "215 19% 35%",
    darkPrimary: "215 20% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },

  // Degradados (enfoque híbrido: degradado en superficies rellenas + color sólido base en texto/bordes)
  {
    id: "grad_aurora",
    labelKey: "theme.accent_grad_aurora",
    category: "gradient",
    swatchHex: "#7c3aed",
    gradientCss: "linear-gradient(135deg, #4f46e5 0%, #9333ea 52%, #0d9488 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(79,70,229,0.78) 0%, rgba(147,51,234,0.78) 52%, rgba(13,148,136,0.78) 100%)",
    lightPrimary: "262 80% 55%",
    darkPrimary: "263 82% 64%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "grad_sunset",
    labelKey: "theme.accent_grad_sunset",
    category: "gradient",
    swatchHex: "#ea580c",
    gradientCss: "linear-gradient(135deg, #e11d48 0%, #f97316 55%, #f59e0b 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(225,29,72,0.78) 0%, rgba(249,115,22,0.78) 55%, rgba(245,158,11,0.78) 100%)",
    lightPrimary: "21 90% 48%",
    darkPrimary: "24 94% 56%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "grad_ocean",
    labelKey: "theme.accent_grad_ocean",
    category: "gradient",
    swatchHex: "#2563eb",
    gradientCss: "linear-gradient(135deg, #06b6d4 0%, #2563eb 52%, #4338ca 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(6,182,212,0.78) 0%, rgba(37,99,235,0.78) 52%, rgba(67,56,202,0.82) 100%)",
    lightPrimary: "217 91% 50%",
    darkPrimary: "213 92% 58%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "grad_royal",
    labelKey: "theme.accent_grad_royal",
    category: "gradient",
    swatchHex: "#7e22ce",
    gradientCss: "linear-gradient(135deg, #a21caf 0%, #6d28d9 58%, #312e81 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(162,28,175,0.78) 0%, rgba(109,40,217,0.80) 58%, rgba(49,46,129,0.84) 100%)",
    lightPrimary: "272 72% 48%",
    darkPrimary: "274 78% 62%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "grad_dawn",
    labelKey: "theme.accent_grad_dawn",
    category: "gradient",
    swatchHex: "#6366f1",
    gradientCss: "linear-gradient(135deg, #0ea5e9 0%, #6366f1 52%, #c026d3 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(14,165,233,0.78) 0%, rgba(99,102,241,0.78) 52%, rgba(192,38,211,0.78) 100%)",
    lightPrimary: "239 84% 60%",
    darkPrimary: "239 86% 67%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
  {
    id: "grad_crimson",
    labelKey: "theme.accent_grad_crimson",
    category: "gradient",
    swatchHex: "#be123c",
    gradientCss: "linear-gradient(135deg, #881337 0%, #e11d48 55%, #dc2626 100%)",
    gradientGlassCss:
      "linear-gradient(90deg, rgba(136,19,55,0.84) 0%, rgba(225,29,72,0.80) 55%, rgba(220,38,38,0.80) 100%)",
    lightPrimary: "345 82% 45%",
    darkPrimary: "347 84% 58%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
  },
];

const STORAGE_KEY = "himnario.accentPalette";
const CHURCH_ACCENT_STORAGE_KEY = "himnario.accentPalette.churchDefault";

export function getChurchDefaultAccentPalette(): AccentPaletteId {
  try {
    const raw = localStorage.getItem(CHURCH_ACCENT_STORAGE_KEY) as AccentPaletteId | null;
    if (raw && ACCENT_PALETTES.some((p) => p.id === raw)) {
      return raw;
    }
  } catch {}
  return "blue";
}

export function saveChurchDefaultAccentPalette(id: AccentPaletteId): void {
  const palette = ACCENT_PALETTES.find((p) => p.id === id) ?? ACCENT_PALETTES[0];
  try {
    localStorage.setItem(CHURCH_ACCENT_STORAGE_KEY, palette.id);
  } catch {}
}

export function getSavedAccentPalette(userUuid?: string | null): AccentPaletteId {
  try {
    if (userUuid) {
      const perUser = localStorage.getItem(`${STORAGE_KEY}.user.${userUuid}`) as AccentPaletteId | null;
      if (perUser && ACCENT_PALETTES.some((p) => p.id === perUser)) {
        return perUser;
      }
      return getChurchDefaultAccentPalette();
    }
    return getChurchDefaultAccentPalette();
  } catch {}
  return "blue";
}

export function applyAccentPalette(id: AccentPaletteId, userUuid?: string | null): void {
  const palette = ACCENT_PALETTES.find((p) => p.id === id) ?? ACCENT_PALETTES[0];
  const root = document.documentElement;
  root.dataset.accent = palette.id;
  root.dataset.accentGradient = palette.gradientCss ? "true" : "false";
  root.style.setProperty("--accent-primary-light", palette.lightPrimary);
  root.style.setProperty("--accent-primary-dark", palette.darkPrimary);
  root.style.setProperty("--accent-primary-fg-light", palette.lightForeground);
  root.style.setProperty("--accent-primary-fg-dark", palette.darkForeground);
  root.style.setProperty("--accent-gradient", palette.gradientCss ?? "none");
  root.style.setProperty("--accent-gradient-glass", palette.gradientGlassCss ?? "none");
  try {
    if (userUuid) {
      localStorage.setItem(`${STORAGE_KEY}.user.${userUuid}`, palette.id);
    }
  } catch {}
}
