import { create } from "zustand";
import { api } from "@/lib/tauriApi";
import { getSavedSlideTransition, saveSlideTransition } from "@/lib/theme";
import { getActiveCustomLocaleTree, getCurrentLocale, useI18nStore } from "@/i18n";
import type {
  AudioOutputInfo,
  BackgroundAsset,
  LiveCountdown,
  LiveLowerThird,
  LiveMediaOverlay,
  LiveNextSetlistItem,
  LiveProjectionPayload,
  LiveReactionKind,
  LiveReactionOverlay,
  LiveScreensaverLogo,
  LiveStageMessage,
  PresentationSlide,
  ProjectionPanicMode,
  ProjectorPreferences,
  ProjectorStylePreset,
  SetlistItem,
  SlideTransitionStyle,
} from "@/types/models";

export interface LiveSongAudioState {
  songUuid: string;
  songTitle: string;
  filename: string;
  playing: boolean;
  muted: boolean;
  currentTime: number;
  duration: number;
}

export interface LiveSongVideoState {
  songUuid: string;
  kind: "video" | "youtube";
  label: string;
  active: boolean;
  playing: boolean;
  muted: boolean;
}

export interface SetlistPlaybackContext {
  setlistUuid: string;
  setlistName: string;
  items: SetlistItem[];
  activeIndex: number;
  onNavigateItem: (index: number, startAtEnd?: boolean) => void | Promise<void>;
}

export const DEFAULT_PREFERENCES: ProjectorPreferences = {
  userUuid: "default",
  isChurchDefault: false,
  uiTheme: "system",
  backgroundColor: "#090d16",
  textColor: "#ffffff",
  accentColor: "#f59e0b",
  fontFamily: "Montserrat",
  songBaseFontSize: 56,
  bibleBaseFontSize: 46,
  bold: true,
  shadowEnabled: true,
  shadowColor: "#000000",
  strokeEnabled: false,
  strokeColor: "#000000",
  strokeWidth: 2,
  autoplaySeconds: 8,
  loopEnabled: false,
  showSlideCounter: true,
  showCredits: true,
  hymnalOverflowMode: "auto_fit",
  bibleOverflowMode: "auto_paginate",
  hymnalWordWrap: true,
  backgroundType: "solid",
  backgroundPath: null,
  backgroundOverlayColor: "#000000",
  backgroundOverlayOpacity: 0.35,
  backgroundBlur: 0,
  screensaverType: "solid",
  screensaverPath: null,
  localMediaDir: null,
  projectorMonitor: null,
  stageMonitor: null,
  autoLockMinutes: 0,
  liveBarStyle: "blue_glass",
  internalStyleJson: null,
  stageStyleJson: null,
  updatedAt: new Date().toISOString(),
};

function loadSavedScreensaverLogo(): LiveScreensaverLogo | null {
  try {
    const raw = window.localStorage.getItem("himnario.church.screensaverLogo");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveScreensaverLogo>;
    if (typeof parsed.dataUrl === "string" && parsed.dataUrl.startsWith("data:image/")) {
      const pos =
        parsed.position === "none" ||
        parsed.position === "top-left" ||
        parsed.position === "top-right" ||
        parsed.position === "bottom-left" ||
        parsed.position === "bottom-right"
          ? parsed.position
          : "center";
      const visibility = parsed.visibility === "always" ? "always" : "screensaver";
      const slideCounterPosition =
        parsed.slideCounterPosition === "top-right" ||
        parsed.slideCounterPosition === "top-left" ||
        parsed.slideCounterPosition === "bottom-right" ||
        parsed.slideCounterPosition === "bottom-left"
          ? parsed.slideCounterPosition
          : "auto";
      const size =
        typeof parsed.size === "number" && Number.isFinite(parsed.size)
          ? Math.max(40, Math.min(200, Math.round(parsed.size)))
          : 100;
      return {
        dataUrl: parsed.dataUrl,
        position: pos,
        visibility,
        slideCounterPosition,
        size,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export interface QuickQueueItem {
  uuid: string;
  title: string;
  /** Defaults to "song" when omitted. */
  itemType?: "song" | "bible" | "alert";
  bibleCode?: string | null;
  bibleBookIndex?: number | null;
  bibleBookName?: string | null;
  bibleChapter?: number | null;
  bibleVerseStart?: number | null;
  bibleVerseEnd?: number | null;
  alertUuid?: string | null;
  alertText?: string | null;
}

interface ProjectionState {
  source: "song" | "bible" | "alert" | "none";
  slides: PresentationSlide[];
  slideIndex: number;
  panicMode: ProjectionPanicMode;
  transposeSemitones: number;
  songUuid: string | null;
  songTitle: string | null;
  songTone: string | null;
  songTypeColor: string | null;
  songIsMix: boolean;
  bibleColor: string | null;
  preferences: ProjectorPreferences;
  projectorOpen: boolean;
  stageOpen: boolean;
  autoplayActive: boolean;
  autoplayRemainingSeconds: number | null;
  scrollRatio: number;
  quickQueue: QuickQueueItem[];
  customStyles: ProjectorStylePreset[];
  customStylesLoaded: boolean;
  backgroundAssets: BackgroundAsset[];
  backgroundAssetsLoaded: boolean;
  maxCharsPerLine: number;
  maxLinesPerSlide: number;
  playMediaOnAllVisors: boolean;
  mediaOverlay: LiveMediaOverlay | null;
  lowerThird: LiveLowerThird | null;
  stageMessage: LiveStageMessage | null;
  countdown: LiveCountdown | null;
  reaction: LiveReactionOverlay | null;
  screensaverLogo: LiveScreensaverLogo | null;
  songAudioState: LiveSongAudioState | null;
  songVideoState: LiveSongVideoState | null;
  songYoutubeState: LiveSongVideoState | null;
  audioOutputInfo: AudioOutputInfo | null;
  setlistPlayback: SetlistPlaybackContext | null;
  slideTransition: SlideTransitionStyle;

  setPreferences: (prefs: ProjectorPreferences) => void;
  setSlideTransition: (style: SlideTransitionStyle) => void;
  setSlideLineLimits: (maxCharsPerLine: number, maxLinesPerSlide: number) => void;
  setPlayMediaOnAllVisors: (enabled: boolean) => void;
  setMediaOverlay: (overlay: LiveMediaOverlay | null) => void;
  updateMediaOverlay: (patch: Partial<LiveMediaOverlay>) => void;
  clearMediaOverlay: () => void;
  setLowerThird: (lowerThird: LiveLowerThird | null) => void;
  setStageMessage: (stageMessage: LiveStageMessage | null) => void;
  setCountdown: (countdown: LiveCountdown | null) => void;
  triggerReaction: (kind: LiveReactionKind, durationMs?: number) => void;
  clearReaction: () => void;
  setScreensaverLogo: (logo: LiveScreensaverLogo | null) => void;
  setSongAudioState: (audioState: LiveSongAudioState | null) => void;
  setSongVideoState: (videoState: LiveSongVideoState | null) => void;
  setSongYoutubeState: (youtubeState: LiveSongVideoState | null) => void;
  setAudioOutputInfo: (info: AudioOutputInfo | null) => void;
  loadCustomStyles: (force?: boolean) => Promise<void>;
  setCustomStyles: (styles: ProjectorStylePreset[]) => void;
  loadBackgroundAssets: (force?: boolean) => Promise<void>;
  setBackgroundAssets: (assets: BackgroundAsset[]) => void;
  setDisplayStatus: (projectorOpen: boolean, stageOpen: boolean) => void;
  setSetlistPlayback: (ctx: SetlistPlaybackContext | null) => void;
  projectSlides: (
    source: "song" | "bible" | "alert",
    slides: PresentationSlide[],
    startIndex?: number,
    meta?: {
      songUuid?: string | null;
      songTitle?: string | null;
      songTone?: string | null;
      songTypeColor?: string | null;
      songIsMix?: boolean;
      bibleColor?: string | null;
      transposeSemitones?: number;
      preserveSetlistPlayback?: boolean;
    }
  ) => void;
  goToSlide: (index: number) => void;
  nextSlide: () => void;
  prevSlide: () => void;
  setPanicMode: (mode: ProjectionPanicMode) => void;
  togglePanicMode: (mode: ProjectionPanicMode) => void;
  clearScreen: () => void;
  clearDeletedSongs: (songUuids: string[]) => void;
  setTransposeSemitones: (semitones: number) => void;
  setAutoplayActive: (active: boolean) => void;
  setAutoplayRemainingSeconds: (seconds: number | null) => void;
  setScrollRatio: (ratio: number) => void;
  addToQuickQueue: (item: QuickQueueItem) => void;
  removeFromQuickQueue: (uuid: string) => void;
  clearQuickQueue: () => void;
  buildPayload: () => LiveProjectionPayload;
  broadcastNow: () => void;
}

let reactionClearTimer: ReturnType<typeof setTimeout> | null = null;

export const useProjectionStore = create<ProjectionState>((set, get) => ({
  source: "none",
  slides: [],
  slideIndex: 0,
  panicMode: "screensaver",
  transposeSemitones: 0,
  songUuid: null,
  songTitle: null,
  songTone: null,
  songTypeColor: null,
  songIsMix: false,
  bibleColor: null,
  preferences: DEFAULT_PREFERENCES,
  projectorOpen: false,
  stageOpen: false,
  autoplayActive: false,
  autoplayRemainingSeconds: null,
  scrollRatio: 0,
  quickQueue: [],
  customStyles: [],
  customStylesLoaded: false,
  backgroundAssets: [],
  backgroundAssetsLoaded: false,
  maxCharsPerLine: 30,
  maxLinesPerSlide: 5,
  playMediaOnAllVisors: false,
  mediaOverlay: null,
  lowerThird: null,
  stageMessage: null,
  countdown: null,
  reaction: null,
  screensaverLogo: loadSavedScreensaverLogo(),
  songAudioState: null,
  songVideoState: null,
  songYoutubeState: null,
  audioOutputInfo: null,
  setlistPlayback: null,
  slideTransition: getSavedSlideTransition(),

  setPreferences: (prefs) => {
    set({ preferences: prefs });
    get().broadcastNow();
  },

  setSlideTransition: (style) => {
    saveSlideTransition(style);
    set({ slideTransition: style });
    get().broadcastNow();
  },

  setSlideLineLimits: (maxCharsPerLine, maxLinesPerSlide) => {
    const chars = Math.max(10, Math.min(120, Math.round(maxCharsPerLine || 30)));
    const lines = Math.max(2, Math.min(20, Math.round(maxLinesPerSlide || 5)));
    if (get().maxCharsPerLine === chars && get().maxLinesPerSlide === lines) return;
    set({ maxCharsPerLine: chars, maxLinesPerSlide: lines });
    get().broadcastNow();
  },

  setPlayMediaOnAllVisors: (enabled) => {
    const prev = get().playMediaOnAllVisors;
    if (prev === enabled) return;
    const currentOverlay = get().mediaOverlay;
    set({
      playMediaOnAllVisors: enabled,
      mediaOverlay: currentOverlay ? { ...currentOverlay, playOnAllVisors: enabled } : null,
    });
    get().broadcastNow();
  },

  setMediaOverlay: (overlay) => {
    const state = get();
    set({
      mediaOverlay: overlay
        ? {
            ...overlay,
            playOnAllVisors: state.playMediaOnAllVisors,
            externalProjectorOpen: state.projectorOpen,
          }
        : null,
      panicMode: overlay ? "normal" : state.panicMode,
    });
    get().broadcastNow();
  },

  updateMediaOverlay: (patch) => {
    const current = get().mediaOverlay;
    if (!current) return;
    set({ mediaOverlay: { ...current, ...patch } });
    get().broadcastNow();
  },

  clearMediaOverlay: () => {
    if (!get().mediaOverlay) return;
    set({ mediaOverlay: null });
    get().broadcastNow();
  },

  setLowerThird: (lowerThird) => {
    set({ lowerThird });
    get().broadcastNow();
  },

  setStageMessage: (stageMessage) => {
    set({ stageMessage });
    get().broadcastNow();
  },

  setCountdown: (countdown) => {
    set({ countdown });
    get().broadcastNow();
  },

  triggerReaction: (kind, durationMs = 5000) => {
    if (reactionClearTimer) {
      clearTimeout(reactionClearTimer);
      reactionClearTimer = null;
    }
    const id = Date.now();
    const safeDuration = Math.max(1500, Math.min(60000, durationMs));
    set({ reaction: { id, kind, durationMs: safeDuration } });
    get().broadcastNow();
    reactionClearTimer = setTimeout(() => {
      reactionClearTimer = null;
      if (get().reaction?.id === id) {
        set({ reaction: null });
        get().broadcastNow();
      }
    }, safeDuration + 150);
  },

  clearReaction: () => {
    if (reactionClearTimer) {
      clearTimeout(reactionClearTimer);
      reactionClearTimer = null;
    }
    if (get().reaction !== null) {
      set({ reaction: null });
      get().broadcastNow();
    }
  },

  setScreensaverLogo: (logo) => {
    try {
      if (logo) {
        window.localStorage.setItem("himnario.church.screensaverLogo", JSON.stringify(logo));
      } else {
        window.localStorage.removeItem("himnario.church.screensaverLogo");
      }
    } catch {
      // ignore storage errors
    }
    set({ screensaverLogo: logo });
    get().broadcastNow();
  },

  setSongAudioState: (songAudioState) => set({ songAudioState }),

  setSongVideoState: (songVideoState) => set({ songVideoState }),

  setSongYoutubeState: (songYoutubeState) => set({ songYoutubeState }),

  setAudioOutputInfo: (audioOutputInfo) => set({ audioOutputInfo }),

  loadCustomStyles: async (force = false) => {
    if (get().customStylesLoaded && !force) return;
    try {
      const list = await api.listProjectorStyles();
      set({ customStyles: list, customStylesLoaded: true });
    } catch {
      set({ customStylesLoaded: true });
    }
  },

  setCustomStyles: (styles) => set({ customStyles: styles, customStylesLoaded: true }),

  loadBackgroundAssets: async (force = false) => {
    if (get().backgroundAssetsLoaded && !force) return;
    try {
      const list = await api.listBackgroundAssets();
      set({ backgroundAssets: list, backgroundAssetsLoaded: true });
    } catch {
      set({ backgroundAssetsLoaded: true });
    }
  },

  setBackgroundAssets: (assets) => set({ backgroundAssets: assets, backgroundAssetsLoaded: true }),

  setDisplayStatus: (projectorOpen, stageOpen) => {
    const currentOverlay = get().mediaOverlay;
    set({
      projectorOpen,
      stageOpen,
      ...(currentOverlay
        ? { mediaOverlay: { ...currentOverlay, externalProjectorOpen: projectorOpen } }
        : {}),
    });
    if (currentOverlay) {
      get().broadcastNow();
    }
  },

  setSetlistPlayback: (ctx) => set({ setlistPlayback: ctx }),

  projectSlides: (source, slides, startIndex = 0, meta) => {
    const clampedIndex = Math.max(0, Math.min(startIndex, Math.max(0, slides.length - 1)));
    const resolvedSongUuid =
      source === "song" ? (meta?.songUuid ?? inferSongUuidFromSlides(slides)) : null;
    set({
      source,
      slides,
      slideIndex: clampedIndex,
      panicMode: "normal",
      scrollRatio: 0,
      songUuid: resolvedSongUuid,
      songTitle: meta?.songTitle ?? null,
      songTone: meta?.songTone ?? null,
      songTypeColor: meta?.songTypeColor ?? null,
      songIsMix: meta?.songIsMix ?? false,
      bibleColor: meta?.bibleColor ?? null,
      transposeSemitones: meta?.transposeSemitones ?? get().transposeSemitones,
      mediaOverlay: null,
      ...(meta?.preserveSetlistPlayback ? {} : { setlistPlayback: null }),
    });
    get().broadcastNow();
  },

  goToSlide: (index) => {
    const { slides } = get();
    if (slides.length === 0) return;
    const clamped = Math.max(0, Math.min(index, slides.length - 1));
    set({ slideIndex: clamped, panicMode: "normal", scrollRatio: 0, mediaOverlay: null });
    get().broadcastNow();
  },

  nextSlide: () => {
    const { slides, slideIndex, preferences, setlistPlayback } = get();
    if (slides.length === 0) return;
    if (slideIndex + 1 < slides.length) {
      set({ slideIndex: slideIndex + 1, panicMode: "normal", scrollRatio: 0, mediaOverlay: null });
      get().broadcastNow();
    } else if (
      setlistPlayback &&
      setlistPlayback.activeIndex + 1 < setlistPlayback.items.length
    ) {
      void setlistPlayback.onNavigateItem(setlistPlayback.activeIndex + 1, false);
    } else if (preferences.loopEnabled) {
      set({ slideIndex: 0, panicMode: "normal", scrollRatio: 0, mediaOverlay: null });
      get().broadcastNow();
    } else {
      set({ autoplayActive: false });
    }
  },

  prevSlide: () => {
    const { slides, slideIndex, setlistPlayback } = get();
    if (slides.length === 0) return;
    if (slideIndex > 0) {
      set({ slideIndex: slideIndex - 1, panicMode: "normal", scrollRatio: 0, mediaOverlay: null });
      get().broadcastNow();
    } else if (setlistPlayback && setlistPlayback.activeIndex > 0) {
      void setlistPlayback.onNavigateItem(setlistPlayback.activeIndex - 1, true);
    }
  },

  setPanicMode: (mode) => {
    set({ panicMode: mode });
    get().broadcastNow();
  },

  togglePanicMode: (mode) => {
    const { panicMode, slides, mediaOverlay } = get();
    if (panicMode === mode) {
      const hasContent = slides.length > 0 || mediaOverlay !== null;
      set({ panicMode: hasContent ? "normal" : "screensaver" });
    } else {
      set({ panicMode: mode });
    }
    get().broadcastNow();
  },

  clearScreen: () => {
    set({
      source: "none",
      slides: [],
      slideIndex: 0,
      panicMode: "screensaver",
      songUuid: null,
      songTitle: null,
      songTone: null,
      songTypeColor: null,
      songIsMix: false,
      bibleColor: null,
      autoplayActive: false,
      autoplayRemainingSeconds: null,
      scrollRatio: 0,
      mediaOverlay: null,
      setlistPlayback: null,
    });
    get().broadcastNow();
  },

  clearDeletedSongs: (songUuids) => {
    const deletedSet = new Set(songUuids.filter(Boolean));
    if (deletedSet.size === 0) return;

    const state = get();
    const currentProjectedSongUuid =
      state.source === "song"
        ? (state.songUuid ?? inferSongUuidFromSlides(state.slides))
        : null;
    const matchesCurrentSong =
      state.source === "song" &&
      ((currentProjectedSongUuid !== null && deletedSet.has(currentProjectedSongUuid)) ||
        state.slides.some((slide) => {
          for (const uuid of deletedSet) {
            if (
              slide.id === uuid ||
              slide.id === `${uuid}-cover` ||
              slide.id === `${uuid}-end`
            ) {
              return true;
            }
          }
          return false;
        }));

    const activeSetlistItem = state.setlistPlayback
      ? (state.setlistPlayback.items[state.setlistPlayback.activeIndex] ?? null)
      : null;
    const matchesActiveSetlistSong =
      activeSetlistItem?.itemType === "song" &&
      Boolean(activeSetlistItem.songUuid) &&
      deletedSet.has(activeSetlistItem.songUuid!);

    const shouldClearLiveSong = matchesCurrentSong || matchesActiveSetlistSong;
    const shouldClearMediaOverlay =
      state.mediaOverlay !== null && deletedSet.has(state.mediaOverlay.songUuid);
    const shouldClearSongAudio =
      state.songAudioState !== null && deletedSet.has(state.songAudioState.songUuid);
    const shouldClearSongVideo =
      state.songVideoState !== null && deletedSet.has(state.songVideoState.songUuid);
    const shouldClearSongYoutube =
      state.songYoutubeState !== null && deletedSet.has(state.songYoutubeState.songUuid);

    const nextQuickQueue = state.quickQueue.filter(
      (item) => (item.itemType ?? "song") !== "song" || !deletedSet.has(item.uuid)
    );
    const quickQueueChanged = nextQuickQueue.length !== state.quickQueue.length;

    let nextSetlistPlayback = state.setlistPlayback;
    let setlistChanged = false;
    if (shouldClearLiveSong) {
      if (state.setlistPlayback !== null) {
        nextSetlistPlayback = null;
        setlistChanged = true;
      }
    } else if (state.setlistPlayback) {
      const filteredItems = state.setlistPlayback.items.filter(
        (item) => !(item.itemType === "song" && item.songUuid && deletedSet.has(item.songUuid))
      );
      if (filteredItems.length !== state.setlistPlayback.items.length) {
        setlistChanged = true;
        if (filteredItems.length === 0) {
          nextSetlistPlayback = null;
        } else {
          const removedBeforeActive = state.setlistPlayback.items
            .slice(0, state.setlistPlayback.activeIndex)
            .filter(
              (item) =>
                item.itemType === "song" && item.songUuid && deletedSet.has(item.songUuid)
            ).length;
          const nextActiveIndex = Math.max(
            0,
            Math.min(
              state.setlistPlayback.activeIndex - removedBeforeActive,
              filteredItems.length - 1
            )
          );
          nextSetlistPlayback = {
            ...state.setlistPlayback,
            items: filteredItems,
            activeIndex: nextActiveIndex,
          };
        }
      }
    }

    if (
      !shouldClearLiveSong &&
      !shouldClearMediaOverlay &&
      !shouldClearSongAudio &&
      !shouldClearSongVideo &&
      !quickQueueChanged &&
      !setlistChanged
    ) {
      return;
    }

    const nextMediaOverlay =
      shouldClearMediaOverlay ||
      (shouldClearLiveSong &&
        state.mediaOverlay !== null &&
        !state.mediaOverlay.songUuid.startsWith("channel:"))
        ? null
        : state.mediaOverlay;

    set({
      ...(shouldClearLiveSong
        ? {
            source: "none" as const,
            slides: [],
            slideIndex: 0,
            panicMode: "screensaver" as const,
            songUuid: null,
            songTitle: null,
            songTone: null,
            songTypeColor: null,
            songIsMix: false,
            bibleColor: null,
            autoplayActive: false,
            autoplayRemainingSeconds: null,
            scrollRatio: 0,
          }
        : {}),
      mediaOverlay: nextMediaOverlay,
      songAudioState: shouldClearSongAudio ? null : state.songAudioState,
      songVideoState: shouldClearSongVideo ? null : state.songVideoState,
      songYoutubeState: shouldClearSongYoutube ? null : state.songYoutubeState,
      quickQueue: nextQuickQueue,
      setlistPlayback: nextSetlistPlayback,
    });

    if (shouldClearLiveSong || shouldClearMediaOverlay || setlistChanged) {
      get().broadcastNow();
    }
  },

  setTransposeSemitones: (semitones) => {
    const clamped = Math.max(-11, Math.min(11, semitones));
    set({ transposeSemitones: clamped });
    get().broadcastNow();
  },

  setAutoplayActive: (active) => {
    const prev = get().autoplayActive;
    const hasOverlay = get().mediaOverlay !== null;
    if (prev === active && !(active && hasOverlay)) return;
    set({
      autoplayActive: active,
      ...(active ? { mediaOverlay: null } : { autoplayRemainingSeconds: null }),
    });
    get().broadcastNow();
  },

  setAutoplayRemainingSeconds: (seconds) => {
    if (get().autoplayRemainingSeconds === seconds) return;
    set({ autoplayRemainingSeconds: seconds });
    get().broadcastNow();
  },

  setScrollRatio: (ratio) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    set({ scrollRatio: clamped });
    void api.broadcastScrollSync(clamped);
  },

  addToQuickQueue: (song) =>
    set((state) =>
      state.quickQueue.some((item) => item.uuid === song.uuid)
        ? state
        : { quickQueue: [...state.quickQueue, song] }
    ),

  removeFromQuickQueue: (uuid) =>
    set((state) => ({ quickQueue: state.quickQueue.filter((item) => item.uuid !== uuid) })),

  clearQuickQueue: () => set({ quickQueue: [] }),

  buildPayload: () => {
    const state = get();
    const nextItem = computeNextSetlistItem(state.setlistPlayback);
    return {
      source: state.source,
      panicMode: state.panicMode,
      currentSlide: state.slides[state.slideIndex] ?? null,
      nextSlide: state.slides[state.slideIndex + 1] ?? null,
      slideIndex: state.slideIndex,
      totalSlides: state.slides.length,
      transposeSemitones: state.transposeSemitones,
      songTitle: state.songTitle,
      songTone: state.songTone,
      maxCharsPerLine: state.maxCharsPerLine,
      maxLinesPerSlide: state.maxLinesPerSlide,
      autoplayActive: state.autoplayActive,
      autoplayRemainingSeconds: state.autoplayRemainingSeconds,
      mediaOverlay: state.mediaOverlay,
      lowerThird: state.lowerThird,
      stageMessage: state.stageMessage,
      countdown: state.countdown,
      reaction: state.reaction,
      screensaverLogo: state.screensaverLogo,
      nextSetlistItem: nextItem,
      slideTransition: state.slideTransition,
      locale: getCurrentLocale(),
      customLocaleTree: getActiveCustomLocaleTree(),
      preferences: state.preferences,
    };
  },

  broadcastNow: () => {
    const payload = get().buildPayload();
    void api.broadcastProjectionState(payload);
  },
}));

function inferSongUuidFromSlides(slides: PresentationSlide[]): string | null {
  for (const slide of slides) {
    if (slide.id.endsWith("-cover")) {
      return slide.id.slice(0, -"-cover".length);
    }
    if (slide.id.endsWith("-end")) {
      return slide.id.slice(0, -"-end".length);
    }
  }
  return null;
}

function computeNextSetlistItem(
  ctx: SetlistPlaybackContext | null
): LiveNextSetlistItem | null {
  if (!ctx) return null;
  const next = ctx.items[ctx.activeIndex + 1];
  if (!next) return null;
  return {
    title: next.songTitle,
    tone: next.toneName ?? null,
    itemType: next.itemType,
  };
}

/**
 * Single reactive selector for any internal preview canvas so Operator preview,
 * External Projector, and Stage Monitor always stay 100% synchronized.
 */
export function useLiveProjectionPayload(): LiveProjectionPayload {
  const source = useProjectionStore((s) => s.source);
  const panicMode = useProjectionStore((s) => s.panicMode);
  const slides = useProjectionStore((s) => s.slides);
  const slideIndex = useProjectionStore((s) => s.slideIndex);
  const transposeSemitones = useProjectionStore((s) => s.transposeSemitones);
  const songTitle = useProjectionStore((s) => s.songTitle);
  const songTone = useProjectionStore((s) => s.songTone);
  const maxCharsPerLine = useProjectionStore((s) => s.maxCharsPerLine);
  const maxLinesPerSlide = useProjectionStore((s) => s.maxLinesPerSlide);
  const autoplayActive = useProjectionStore((s) => s.autoplayActive);
  const autoplayRemainingSeconds = useProjectionStore((s) => s.autoplayRemainingSeconds);
  const mediaOverlay = useProjectionStore((s) => s.mediaOverlay);
  const lowerThird = useProjectionStore((s) => s.lowerThird);
  const stageMessage = useProjectionStore((s) => s.stageMessage);
  const countdown = useProjectionStore((s) => s.countdown);
  const screensaverLogo = useProjectionStore((s) => s.screensaverLogo);
  const setlistPlayback = useProjectionStore((s) => s.setlistPlayback);
  const slideTransition = useProjectionStore((s) => s.slideTransition);
  const preferences = useProjectionStore((s) => s.preferences);
  const locale = useI18nStore((s) => s.locale);
  useI18nStore((s) => s.customLocales);

  return {
    source,
    panicMode,
    currentSlide: slides[slideIndex] ?? null,
    nextSlide: slides[slideIndex + 1] ?? null,
    slideIndex,
    totalSlides: slides.length,
    transposeSemitones,
    songTitle,
    songTone,
    maxCharsPerLine,
    maxLinesPerSlide,
    autoplayActive,
    autoplayRemainingSeconds,
    mediaOverlay,
    lowerThird,
    stageMessage,
    countdown,
    screensaverLogo,
    nextSetlistItem: computeNextSetlistItem(setlistPlayback),
    slideTransition,
    locale,
    customLocaleTree: getActiveCustomLocaleTree(),
    preferences,
  };
}
