import { create } from "zustand";
import { api } from "@/lib/tauriApi";

export type ShortcutActionId =
  | "focus_search"
  | "close_active_item"
  | "next_slide"
  | "prev_slide"
  | "toggle_autoplay"
  | "toggle_song_audio"
  | "toggle_song_video"
  | "toggle_blackout"
  | "toggle_clear_text"
  | "clear_screen"
  | "toggle_projector"
  | "toggle_stage"
  | "nav_dashboard"
  | "nav_hymnal"
  | "nav_bible"
  | "nav_alerts"
  | "nav_setlists"
  | "nav_styles"
  | "nav_stats"
  | "nav_settings";

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  label: string;
  description: string;
  category: "Proyección en Vivo" | "Búsqueda y Navegación";
  defaultCombo: string;
}

export const SHORTCUT_ACTIONS: ShortcutActionMeta[] = [
  {
    id: "focus_search",
    label: "Enfocar buscador",
    description: "Activa el campo de búsqueda visible en la pantalla actual",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+B",
  },
  {
    id: "close_active_item",
    label: "Cerrar elemento abierto",
    description: "Cierra la canción, lectura bíblica o alerta abierta en la pantalla actual",
    category: "Búsqueda y Navegación",
    defaultCombo: "Escape",
  },
  {
    id: "nav_dashboard",
    label: "Ir a Inicio",
    description: "Abre el panel de inicio / dashboard principal",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+0",
  },
  {
    id: "nav_hymnal",
    label: "Ir a Himnario",
    description: "Abre la pantalla principal de canciones",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+1",
  },
  {
    id: "nav_bible",
    label: "Ir a Biblia",
    description: "Abre el módulo de lectura y búsqueda bíblica",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+2",
  },
  {
    id: "nav_alerts",
    label: "Ir a Alertas",
    description: "Abre el módulo de alertas y anuncios en pantalla",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+3",
  },
  {
    id: "nav_setlists",
    label: "Ir a Listas de Culto",
    description: "Abre las listas de culto y cola rápida",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+4",
  },
  {
    id: "nav_styles",
    label: "Ir a Estilos",
    description: "Abre el administrador de estilos, temas y visores",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+5",
  },
  {
    id: "nav_stats",
    label: "Ir a Estadísticas",
    description: "Abre el panel de métricas y gráficos",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+6",
  },
  {
    id: "nav_settings",
    label: "Abrir Configuración",
    description: "Accede a los ajustes del sistema y atajos",
    category: "Búsqueda y Navegación",
    defaultCombo: "Mod+,",
  },
  {
    id: "prev_slide",
    label: "Diapositiva anterior",
    description: "Retrocede a la diapositiva o versículo anterior",
    category: "Proyección en Vivo",
    defaultCombo: "ArrowLeft",
  },
  {
    id: "next_slide",
    label: "Diapositiva siguiente",
    description: "Avanza a la siguiente diapositiva o versículo",
    category: "Proyección en Vivo",
    defaultCombo: "ArrowRight",
  },
  {
    id: "toggle_autoplay",
    label: "Iniciar / Pausar Autoplay",
    description: "Activa o pausa el avance automático de diapositivas",
    category: "Proyección en Vivo",
    defaultCombo: "Space",
  },
  {
    id: "toggle_song_audio",
    label: "Reproducir / Pausar audio de canción",
    description: "Controla la pista de audio vinculada a la canción (independiente de la letra)",
    category: "Proyección en Vivo",
    defaultCombo: "A",
  },
  {
    id: "toggle_song_video",
    label: "Reproducir / Pausar video de canción",
    description: "Controla el video local o YouTube vinculado a la canción",
    category: "Proyección en Vivo",
    defaultCombo: "V",
  },
  {
    id: "toggle_blackout",
    label: "Negro total (Blackout)",
    description: "Alterna pantalla completamente negra en proyección",
    category: "Proyección en Vivo",
    defaultCombo: "B",
  },
  {
    id: "toggle_clear_text",
    label: "Ocultar letra / Solo fondo",
    description: "Oculta el texto manteniendo el fondo visible",
    category: "Proyección en Vivo",
    defaultCombo: "C",
  },
  {
    id: "clear_screen",
    label: "Limpiar pantalla / Salvapantallas",
    description: "Vuelve al salvapantallas de la iglesia",
    category: "Proyección en Vivo",
    defaultCombo: "L",
  },
  {
    id: "toggle_projector",
    label: "Proyector Externo",
    description: "Abre o cierra la ventana del proyector externo",
    category: "Proyección en Vivo",
    defaultCombo: "Mod+P",
  },
  {
    id: "toggle_stage",
    label: "Retorno de Escenario",
    description: "Abre o cierra la ventana de retorno para músicos",
    category: "Proyección en Vivo",
    defaultCombo: "Mod+R",
  },
];

export const DEFAULT_SHORTCUTS: Record<ShortcutActionId, string> = SHORTCUT_ACTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.defaultCombo;
    return acc;
  },
  {} as Record<ShortcutActionId, string>
);

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

/** Splits a stored shortcut string (e.g. "Mod+K", "ArrowRight", "B") into displayable key caps. */
export function formatShortcutKeys(combo: string, isMac = isMacPlatform()): string[] {
  if (!combo) return [];
  return combo.split("+").map((part) => {
    switch (part) {
      case "Mod":
        return isMac ? "⌘" : "Ctrl";
      case "Ctrl":
        return isMac ? "⌃" : "Ctrl";
      case "Alt":
        return isMac ? "⌥" : "Alt";
      case "Shift":
        return isMac ? "⇧" : "Shift";
      case "ArrowLeft":
        return "←";
      case "ArrowRight":
        return "→";
      case "ArrowUp":
        return "↑";
      case "ArrowDown":
        return "↓";
      case "Space":
        return isMac ? "␣" : "Espacio";
      case "Escape":
        return "Esc";
      case "Enter":
        return "↵";
      default:
        return part.length === 1 ? part.toUpperCase() : part;
    }
  });
}

export function comboHasModifier(combo: string): boolean {
  return /^(Mod|Ctrl|Alt)\+/.test(combo) || combo.includes("+");
}

function normalizeEventKey(e: KeyboardEvent): string | null {
  const k = e.key;
  if (["Control", "Meta", "Alt", "Shift", "AltGraph", "CapsLock", "Tab"].includes(k)) {
    return null;
  }

  // Use physical `e.code` for letters/digits/punctuation when modifiers are held
  // so Windows (Spanish/LatAm layouts) and macOS (Option+1 = "¡") both resolve consistently.
  const code = e.code || "";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (code === "Space" || k === " ") return "Space";
  if (code === "Comma") return ",";
  if (code === "Period") return ".";
  if (code === "Slash") return "/";

  if (k.startsWith("Arrow")) return k;
  if (k === "Escape" || k === "Enter" || k === "Backspace") return k;
  if (/^F([1-9]|1[0-2])$/i.test(k)) return k.toUpperCase();
  if (k.length === 1) return k.toUpperCase();
  return null;
}

/** Converts a KeyboardEvent into a canonical shortcut string (e.g. "Mod+K", "B", "ArrowLeft"). */
export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  // Ignore Windows AltGr (Ctrl+Alt synthetic state used to type @, #, [, ])
  if (typeof e.getModifierState === "function" && e.getModifierState("AltGraph")) {
    return null;
  }
  const key = normalizeEventKey(e);
  if (!key) return null;
  const parts: string[] = [];
  if (e.metaKey || e.ctrlKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey && (parts.length > 0 || key.length > 1)) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

/** Checks whether a KeyboardEvent matches a stored shortcut combination (cross-platform Windows + macOS). */
export function matchesShortcutEvent(e: KeyboardEvent, combo: string): boolean {
  if (!combo) return false;
  if (typeof e.getModifierState === "function" && e.getModifierState("AltGraph")) {
    return false;
  }
  const parts = combo.split("+");
  const expectedKey = parts[parts.length - 1];
  const needsMod = parts.includes("Mod") || parts.includes("Ctrl");
  const needsAlt = parts.includes("Alt");
  const needsShift = parts.includes("Shift");

  const hasMod = e.metaKey || e.ctrlKey;
  if (hasMod !== needsMod) return false;
  if (e.altKey !== needsAlt) return false;
  if (needsMod || needsAlt || needsShift) {
    if (e.shiftKey !== needsShift) return false;
  }

  const actualKey = normalizeEventKey(e);
  if (!actualKey) return false;
  return actualKey.toLowerCase() === expectedKey.toLowerCase();
}

interface ShortcutsState {
  shortcuts: Record<ShortcutActionId, string>;
  loaded: boolean;
  recording: boolean;
  setRecording: (recording: boolean) => void;
  loadShortcuts: () => Promise<void>;
  saveShortcuts: (next: Record<ShortcutActionId, string>) => Promise<void>;
  resetToDefaults: () => Promise<void>;
}

export const useShortcutsStore = create<ShortcutsState>((set) => ({
  shortcuts: { ...DEFAULT_SHORTCUTS },
  loaded: false,
  recording: false,

  setRecording: (recording) => set({ recording }),

  loadShortcuts: async () => {
    try {
      const saved = await api.listKeyboardShortcuts();
      const merged: Record<ShortcutActionId, string> = { ...DEFAULT_SHORTCUTS };
      for (const item of saved) {
        if (item.action in merged && item.shortcut.trim()) {
          merged[item.action as ShortcutActionId] = item.shortcut.trim();
        }
      }
      set({ shortcuts: merged, loaded: true });
    } catch {
      set({ shortcuts: { ...DEFAULT_SHORTCUTS }, loaded: true });
    }
  },

  saveShortcuts: async (next) => {
    const payload = (Object.keys(next) as ShortcutActionId[]).map((action) => ({
      action,
      shortcut: next[action],
    }));
    await api.saveKeyboardShortcuts(payload);
    set({ shortcuts: { ...next }, loaded: true });
  },

  resetToDefaults: async () => {
    const payload = (Object.keys(DEFAULT_SHORTCUTS) as ShortcutActionId[]).map((action) => ({
      action,
      shortcut: DEFAULT_SHORTCUTS[action],
    }));
    await api.saveKeyboardShortcuts(payload);
    set({ shortcuts: { ...DEFAULT_SHORTCUTS }, loaded: true });
  },
}));
