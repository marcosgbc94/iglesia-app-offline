import { create } from "zustand";
import type { ChurchConfig, User } from "@/types/models";

export type ActiveNavTab =
  | "hymnal"
  | "bible"
  | "alerts"
  | "setlists"
  | "styles"
  | "stats"
  | "authors"
  | "tags"
  | "languages"
  | "songTypes"
  | "sources"
  | "settings";

export interface OpenBibleReading {
  id: string;
  label?: string;
  bibleCode: string | null;
  bookIndex: number | null;
  bookName: string | null;
  chapter: number | null;
  selectedVerse: number | null;
}

interface AppState {
  activeUser: User | null;
  church: ChurchConfig | null;
  cloudSyncEnabled: boolean;
  activeTab: ActiveNavTab;
  navHistory: ActiveNavTab[];
  navHistoryIndex: number;
  uiTheme: "light" | "dark" | "system";
  // Parallel preserved state for Hymnal & Bible
  selectedSongUuid: string | null;
  bibleReadings: OpenBibleReading[];
  activeBibleReadingId: string | null;
  stylesInitialModule: "hymnal" | "bible" | "alerts" | "screensaver";
  stylesInitialTarget: "internal" | "projector" | "stage";

  setSession: (user: User | null, church?: ChurchConfig | null) => void;
  setChurch: (church: ChurchConfig | null) => void;
  setCloudSyncEnabled: (enabled: boolean) => void;
  setActiveTab: (tab: ActiveNavTab) => void;
  openStylesFor: (
    module: "hymnal" | "bible" | "alerts" | "screensaver",
    target?: "internal" | "projector" | "stage"
  ) => void;
  goBack: () => void;
  goForward: () => void;
  resetNavHistory: (initialTab?: ActiveNavTab) => void;
  setUiTheme: (theme: "light" | "dark" | "system") => void;
  setSelectedSongUuid: (uuid: string | null) => void;
  openBibleReading: (reading: OpenBibleReading) => void;
  updateBibleReading: (id: string, patch: Partial<OpenBibleReading>) => void;
  closeBibleReading: (id: string) => void;
  setActiveBibleReadingId: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeUser: null,
  church: null,
  cloudSyncEnabled: false,
  activeTab: "hymnal",
  navHistory: ["hymnal"],
  navHistoryIndex: 0,
  uiTheme: "dark",
  selectedSongUuid: null,
  bibleReadings: [],
  activeBibleReadingId: null,
  stylesInitialModule: "hymnal",
  stylesInitialTarget: "projector",

  setSession: (user, church) =>
    set((state) => ({
      activeUser: user,
      church: church !== undefined ? church : state.church,
    })),

  setChurch: (church) => set({ church }),
  setCloudSyncEnabled: (enabled) => set({ cloudSyncEnabled: enabled }),
  setActiveTab: (tab) =>
    set((state) => {
      if (tab === state.activeTab) return state;
      const truncated = state.navHistory.slice(0, state.navHistoryIndex + 1);
      const nextHistory = [...truncated, tab].slice(-50);
      return {
        activeTab: tab,
        navHistory: nextHistory,
        navHistoryIndex: nextHistory.length - 1,
      };
    }),

  openStylesFor: (module, target = "internal") =>
    set((state) => {
      const nextHistory =
        state.activeTab === "styles"
          ? state.navHistory
          : [...state.navHistory.slice(0, state.navHistoryIndex + 1), "styles" as ActiveNavTab].slice(-50);
      return {
        stylesInitialModule: module,
        stylesInitialTarget: target,
        activeTab: "styles",
        navHistory: nextHistory,
        navHistoryIndex: nextHistory.length - 1,
      };
    }),

  goBack: () =>
    set((state) => {
      if (state.navHistoryIndex <= 0) return state;
      const nextIndex = state.navHistoryIndex - 1;
      return {
        navHistoryIndex: nextIndex,
        activeTab: state.navHistory[nextIndex],
      };
    }),

  goForward: () =>
    set((state) => {
      if (state.navHistoryIndex >= state.navHistory.length - 1) return state;
      const nextIndex = state.navHistoryIndex + 1;
      return {
        navHistoryIndex: nextIndex,
        activeTab: state.navHistory[nextIndex],
      };
    }),

  resetNavHistory: (initialTab = "hymnal") =>
    set({
      activeTab: initialTab,
      navHistory: [initialTab],
      navHistoryIndex: 0,
    }),
  setUiTheme: (theme) => set({ uiTheme: theme }),
  setSelectedSongUuid: (uuid) => set({ selectedSongUuid: uuid }),

  openBibleReading: (reading) =>
    set((state) => {
      const existing = state.bibleReadings.find((r) => r.id === reading.id);
      if (existing) {
        return { activeBibleReadingId: existing.id };
      }
      const next = [...state.bibleReadings, reading];
      return { bibleReadings: next, activeBibleReadingId: reading.id };
    }),

  updateBibleReading: (id, patch) =>
    set((state) => ({
      bibleReadings: state.bibleReadings.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    })),

  closeBibleReading: (id) =>
    set((state) => {
      const filtered = state.bibleReadings.filter((r) => r.id !== id);
      const nextActive =
        state.activeBibleReadingId === id ? filtered[filtered.length - 1]?.id ?? null : state.activeBibleReadingId;
      return { bibleReadings: filtered, activeBibleReadingId: nextActive };
    }),

  setActiveBibleReadingId: (id) => set({ activeBibleReadingId: id }),
}));
