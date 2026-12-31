import { create } from "zustand";
import { api } from "@/lib/tauriApi";
import { tCurrent, type TranslationKey } from "@/i18n";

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
  | "nav_planner"
  | "nav_styles"
  | "nav_stats"
  | "nav_church"
  | "nav_settings";

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  category: "live" | "navigation";
  defaultCombo: string;
}

export const SHORTCUT_ACTIONS: ShortcutActionMeta[] = [
  {
    id: "focus_search",
    labelKey: "shortcuts.focus_search_label",
    descriptionKey: "shortcuts.focus_search_desc",
    category: "navigation",
    defaultCombo: "Mod+B",
  },
  {
    id: "close_active_item",
    labelKey: "shortcuts.close_active_item_label",
    descriptionKey: "shortcuts.close_active_item_desc",
    category: "navigation",
    defaultCombo: "Escape",
  },
  {
    id: "nav_dashboard",
    labelKey: "shortcuts.nav_dashboard_label",
    descriptionKey: "shortcuts.nav_dashboard_desc",
    category: "navigation",
    defaultCombo: "Mod+0",
  },
  {
    id: "nav_hymnal",
    labelKey: "shortcuts.nav_hymnal_label",
    descriptionKey: "shortcuts.nav_hymnal_desc",
    category: "navigation",
    defaultCombo: "Mod+1",
  },
  {
    id: "nav_bible",
    labelKey: "shortcuts.nav_bible_label",
    descriptionKey: "shortcuts.nav_bible_desc",
    category: "navigation",
    defaultCombo: "Mod+2",
  },
  {
    id: "nav_alerts",
    labelKey: "shortcuts.nav_alerts_label",
    descriptionKey: "shortcuts.nav_alerts_desc",
    category: "navigation",
    defaultCombo: "Mod+3",
  },
  {
    id: "nav_setlists",
    labelKey: "shortcuts.nav_setlists_label",
    descriptionKey: "shortcuts.nav_setlists_desc",
    category: "navigation",
    defaultCombo: "Mod+4",
  },
  {
    id: "nav_planner",
    labelKey: "shortcuts.nav_planner_label",
    descriptionKey: "shortcuts.nav_planner_desc",
    category: "navigation",
    defaultCombo: "Mod+5",
  },
  {
    id: "nav_styles",
    labelKey: "shortcuts.nav_styles_label",
    descriptionKey: "shortcuts.nav_styles_desc",
    category: "navigation",
    defaultCombo: "Mod+6",
  },
  {
    id: "nav_stats",
    labelKey: "shortcuts.nav_stats_label",
    descriptionKey: "shortcuts.nav_stats_desc",
    category: "navigation",
    defaultCombo: "Mod+7",
  },
  {
    id: "nav_church",
    labelKey: "shortcuts.nav_church_label",
    descriptionKey: "shortcuts.nav_church_desc",
    category: "navigation",
    defaultCombo: "Mod+.",
  },
  {
    id: "nav_settings",
    labelKey: "shortcuts.nav_settings_label",
    descriptionKey: "shortcuts.nav_settings_desc",
    category: "navigation",
    defaultCombo: "Mod+,",
  },
  {
    id: "prev_slide",
    labelKey: "shortcuts.prev_slide_label",
    descriptionKey: "shortcuts.prev_slide_desc",
    category: "live",
    defaultCombo: "ArrowLeft",
  },
  {
    id: "next_slide",
    labelKey: "shortcuts.next_slide_label",
    descriptionKey: "shortcuts.next_slide_desc",
    category: "live",
    defaultCombo: "ArrowRight",
  },
  {
    id: "toggle_autoplay",
    labelKey: "shortcuts.toggle_autoplay_label",
    descriptionKey: "shortcuts.toggle_autoplay_desc",
    category: "live",
    defaultCombo: "Space",
  },
  {
    id: "toggle_song_audio",
    labelKey: "shortcuts.toggle_song_audio_label",
    descriptionKey: "shortcuts.toggle_song_audio_desc",
    category: "live",
    defaultCombo: "A",
  },
  {
    id: "toggle_song_video",
    labelKey: "shortcuts.toggle_song_video_label",
    descriptionKey: "shortcuts.toggle_song_video_desc",
    category: "live",
    defaultCombo: "V",
  },
  {
    id: "toggle_blackout",
    labelKey: "shortcuts.toggle_blackout_label",
    descriptionKey: "shortcuts.toggle_blackout_desc",
    category: "live",
    defaultCombo: "B",
  },
  {
    id: "toggle_clear_text",
    labelKey: "shortcuts.toggle_clear_text_label",
    descriptionKey: "shortcuts.toggle_clear_text_desc",
    category: "live",
    defaultCombo: "C",
  },
  {
    id: "clear_screen",
    labelKey: "shortcuts.clear_screen_label",
    descriptionKey: "shortcuts.clear_screen_desc",
    category: "live",
    defaultCombo: "L",
  },
  {
    id: "toggle_projector",
    labelKey: "shortcuts.toggle_projector_label",
    descriptionKey: "shortcuts.toggle_projector_desc",
    category: "live",
    defaultCombo: "Mod+P",
  },
  {
    id: "toggle_stage",
    labelKey: "shortcuts.toggle_stage_label",
    descriptionKey: "shortcuts.toggle_stage_desc",
    category: "live",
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
        return isMac ? "␣" : tCurrent("shortcuts.spaceKey");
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

const BARE_NAV_WARNING_KEYS = new Set(["arrowup", "arrowdown", "space", " ", "enter", "tab"]);
const BARE_OVERLAY_GUARD_KEYS = new Set([
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "space",
  " ",
  "enter",
  "tab",
  "pageup",
  "pagedown",
  "home",
  "end",
]);

/** Returns true when a shortcut uses a bare navigation key (without Ctrl/Alt/Shift) that may overlap with list/scroll navigation. */
export function isBareNavigationCombo(combo: string): boolean {
  if (!combo || comboHasModifier(combo)) return false;
  return BARE_NAV_WARNING_KEYS.has(combo.trim().toLowerCase());
}

/** Returns true when a shortcut uses any bare directional/action key that should yield to open dialogs, menus, and listboxes. */
export function isBareOverlayGuardCombo(combo: string): boolean {
  if (!combo || comboHasModifier(combo)) return false;
  return BARE_OVERLAY_GUARD_KEYS.has(combo.trim().toLowerCase());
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
