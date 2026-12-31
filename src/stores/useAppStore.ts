import { create } from "zustand";
import type { ChurchConfig, User } from "@/types/models";

export type ActiveNavTab =
  | "dashboard"
  | "hymnal"
  | "bible"
  | "alerts"
  | "setlists"
  | "planner"
  | "styles"
  | "stats"
  | "church"
  | "authors"
  | "tags"
  | "languages"
  | "songTypes"
  | "musicGenres"
  | "sources"
  | "settings";

export interface BreadcrumbSubLabel {
  tab: ActiveNavTab;
  label: string;
  /** Optional intermediate clickable level between the module tab and `label` (e.g. Song Title > Edit). */
  parent?: {
    label: string;
    onClick: () => void;
  };
  /** Optional click handler on the module tab breadcrumb itself (e.g. Hymnal > Song Title > Edit). */
  onTabClick?: () => void;
}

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
  // Parallel preserved state for Hymnal, Bible & Alerts
  selectedSongUuid: string | null;
  songOpenSeq: number;
  selectedAlertUuid: string | null;
  selectedSetlistUuid: string | null;
  viewProgress: { tab: ActiveNavTab; current: number; total: number } | null;
  breadcrumbSubLabel: BreadcrumbSubLabel | null;
  bibleReadings: OpenBibleReading[];
  activeBibleReadingId: string | null;
  stylesInitialModule: "hymnal" | "bible" | "alerts" | "screensaver";
  stylesInitialTarget: "internal" | "projector" | "stage";
  requestedSettingsSection: string | null;
  requestedChurchTab: string | null;
  navigationGuard: ((proceed: () => void) => void) | null;

  setSession: (user: User | null, church?: ChurchConfig | null) => void;
  setChurch: (church: ChurchConfig | null) => void;
  setCloudSyncEnabled: (enabled: boolean) => void;
  setNavigationGuard: (guard: ((proceed: () => void) => void) | null) => void;
  setActiveTab: (tab: ActiveNavTab) => void;
  openStylesFor: (
    module: "hymnal" | "bible" | "alerts" | "screensaver",
    target?: "internal" | "projector" | "stage"
  ) => void;
  openSettingsSection: (section: string) => void;
  clearRequestedSettingsSection: () => void;
  clearRequestedChurchTab: () => void;
  goBack: () => void;
  goForward: () => void;
  resetNavHistory: (initialTab?: ActiveNavTab) => void;
  setUiTheme: (theme: "light" | "dark" | "system") => void;
  setSelectedSongUuid: (uuid: string | null, options?: { autoProject?: boolean }) => void;
  setSelectedAlertUuid: (uuid: string | null) => void;
  setSelectedSetlistUuid: (uuid: string | null) => void;
  setViewProgress: (progress: { tab: ActiveNavTab; current: number; total: number } | null) => void;
  setBreadcrumbSubLabel: (sub: BreadcrumbSubLabel | null) => void;
  openBibleReading: (reading: OpenBibleReading) => void;
  updateBibleReading: (id: string, patch: Partial<OpenBibleReading>) => void;
  closeBibleReading: (id: string) => void;
  setActiveBibleReadingId: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  activeUser: null,
  church: null,
  cloudSyncEnabled: false,
  activeTab: "dashboard",
  navHistory: ["dashboard"],
  navHistoryIndex: 0,
  uiTheme: "dark",
  selectedSongUuid: null,
  songOpenSeq: 0,
  selectedAlertUuid: null,
  selectedSetlistUuid: null,
  viewProgress: null,
  breadcrumbSubLabel: null,
  bibleReadings: [],
  activeBibleReadingId: null,
  stylesInitialModule: "hymnal",
  stylesInitialTarget: "projector",
  requestedSettingsSection: null,
  requestedChurchTab: null,
  navigationGuard: null,

  setSession: (user, church) =>
    set((state) => {
      const userChanged = state.activeUser?.uuid !== (user?.uuid ?? undefined);
      if (!user || userChanged) {
        return {
          activeUser: user,
          church: church !== undefined ? church : state.church,
          selectedSongUuid: null,
          selectedAlertUuid: null,
          selectedSetlistUuid: null,
          bibleReadings: [],
          activeBibleReadingId: null,
          activeTab: "dashboard",
          navHistory: ["dashboard"],
          navHistoryIndex: 0,
          navigationGuard: null,
        };
      }
      return {
        activeUser: user,
        church: church !== undefined ? church : state.church,
      };
    }),

  setChurch: (church) => set({ church }),

  openSettingsSection: (section) => {
    if (section === "church" || section === "people" || section === "users") {
      set({
        requestedChurchTab: section === "church" ? "general" : section,
      });
      get().setActiveTab("church");
      return;
    }
    set({ requestedSettingsSection: section });
    get().setActiveTab("settings");
  },

  clearRequestedSettingsSection: () => set({ requestedSettingsSection: null }),
  clearRequestedChurchTab: () => set({ requestedChurchTab: null }),
  setCloudSyncEnabled: (enabled) => set({ cloudSyncEnabled: enabled }),
  setNavigationGuard: (guard) => set({ navigationGuard: guard }),
  setActiveTab: (tab) => {
    const state = get();
    if (tab === state.activeTab) return;
    const doNavigate = () =>
      set((s) => {
        if (tab === s.activeTab) return s;
        const truncated = s.navHistory.slice(0, s.navHistoryIndex + 1);
        const nextHistory = [...truncated, tab].slice(-50);
        return {
          activeTab: tab,
          navHistory: nextHistory,
          navHistoryIndex: nextHistory.length - 1,
        };
      });
    if (state.navigationGuard) {
      state.navigationGuard(() => {
        set({ navigationGuard: null });
        doNavigate();
      });
      return;
    }
    doNavigate();
  },

  openStylesFor: (module, target = "internal") => {
    const state = get();
    const doNavigate = () =>
      set((s) => {
        const nextHistory =
          s.activeTab === "styles"
            ? s.navHistory
            : [...s.navHistory.slice(0, s.navHistoryIndex + 1), "styles" as ActiveNavTab].slice(-50);
        return {
          stylesInitialModule: module,
          stylesInitialTarget: target,
          activeTab: "styles",
          navHistory: nextHistory,
          navHistoryIndex: nextHistory.length - 1,
        };
      });
    if (state.navigationGuard && state.activeTab !== "styles") {
      state.navigationGuard(() => {
        set({ navigationGuard: null });
        doNavigate();
      });
      return;
    }
    doNavigate();
  },

  goBack: () => {
    const state = get();
    if (state.navHistoryIndex <= 0) return;
    const doNavigate = () =>
      set((s) => {
        if (s.navHistoryIndex <= 0) return s;
        const nextIndex = s.navHistoryIndex - 1;
        return {
          navHistoryIndex: nextIndex,
          activeTab: s.navHistory[nextIndex],
        };
      });
    if (state.navigationGuard) {
      state.navigationGuard(() => {
        set({ navigationGuard: null });
        doNavigate();
      });
      return;
    }
    doNavigate();
  },

  goForward: () => {
    const state = get();
    if (state.navHistoryIndex >= state.navHistory.length - 1) return;
    const doNavigate = () =>
      set((s) => {
        if (s.navHistoryIndex >= s.navHistory.length - 1) return s;
        const nextIndex = s.navHistoryIndex + 1;
        return {
          navHistoryIndex: nextIndex,
          activeTab: s.navHistory[nextIndex],
        };
      });
    if (state.navigationGuard) {
      state.navigationGuard(() => {
        set({ navigationGuard: null });
        doNavigate();
      });
      return;
    }
    doNavigate();
  },

  resetNavHistory: (initialTab = "dashboard") =>
    set({
      activeTab: initialTab,
      navHistory: [initialTab],
      navHistoryIndex: 0,
    }),
  setUiTheme: (theme) => set({ uiTheme: theme }),
  setSelectedSongUuid: (uuid, options) =>
    set((state) => ({
      selectedSongUuid: uuid,
      songOpenSeq:
        uuid && options?.autoProject !== false ? state.songOpenSeq + 1 : state.songOpenSeq,
    })),
  setSelectedAlertUuid: (uuid) => set({ selectedAlertUuid: uuid }),
  setSelectedSetlistUuid: (uuid) => set({ selectedSetlistUuid: uuid }),
  setViewProgress: (progress) =>
    set((state) => {
      const prev = state.viewProgress;
      if (
        prev === progress ||
        (prev &&
          progress &&
          prev.tab === progress.tab &&
          prev.current === progress.current &&
          prev.total === progress.total)
      ) {
        return state;
      }
      return { viewProgress: progress };
    }),
  setBreadcrumbSubLabel: (sub) =>
    set((state) => {
      const prev = state.breadcrumbSubLabel;
      if (
        prev === sub ||
        (prev &&
          sub &&
          prev.tab === sub.tab &&
          prev.label === sub.label &&
          prev.parent?.label === sub.parent?.label &&
          Boolean(prev.onTabClick) === Boolean(sub.onTabClick))
      ) {
        return state;
      }
      return { breadcrumbSubLabel: sub };
    }),

  openBibleReading: (reading) =>
    set((state) => {
      const existing = state.bibleReadings.find((r) => r.id === reading.id);
      if (existing) {
        return {
          bibleReadings: state.bibleReadings.map((r) =>
            r.id === reading.id ? { ...r, ...reading } : r
          ),
          activeBibleReadingId: existing.id,
        };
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
