import { create } from "zustand";
import { api } from "@/lib/tauriApi";
import { getSavedSlideTransition, saveSlideTransition } from "@/lib/theme";
import { getActiveCustomLocaleTree, getCurrentLocale, useI18nStore } from "@/i18n";
import type {
  AudioOutputInfo,
  LiveCountdown,
  LiveLowerThird,
  LiveMediaOverlay,
  LiveNextSetlistItem,
  LiveProjectionPayload,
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
      return { dataUrl: parsed.dataUrl, position: pos };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

interface ProjectionState {
  source: "song" | "bible" | "alert" | "none";
  slides: PresentationSlide[];
  slideIndex: number;
  panicMode: ProjectionPanicMode;
  transposeSemitones: number;
  songTitle: string | null;
  songTone: string | null;
  songTypeColor: string | null;
  songIsMix: boolean;
  preferences: ProjectorPreferences;
  projectorOpen: boolean;
  stageOpen: boolean;
  autoplayActive: boolean;
  autoplayRemainingSeconds: number | null;
  scrollRatio: number;
  quickQueue: { uuid: string; title: string }[];
  customStyles: ProjectorStylePreset[];
  customStylesLoaded: boolean;
  maxCharsPerLine: number;
  maxLinesPerSlide: number;
  playMediaOnAllVisors: boolean;
  mediaOverlay: LiveMediaOverlay | null;
  lowerThird: LiveLowerThird | null;
  stageMessage: LiveStageMessage | null;
  countdown: LiveCountdown | null;
  screensaverLogo: LiveScreensaverLogo | null;
  songAudioState: LiveSongAudioState | null;
  songVideoState: LiveSongVideoState | null;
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
  setScreensaverLogo: (logo: LiveScreensaverLogo | null) => void;
  setSongAudioState: (audioState: LiveSongAudioState | null) => void;
  setSongVideoState: (videoState: LiveSongVideoState | null) => void;
  setAudioOutputInfo: (info: AudioOutputInfo | null) => void;
  loadCustomStyles: (force?: boolean) => Promise<void>;
  setCustomStyles: (styles: ProjectorStylePreset[]) => void;
  setDisplayStatus: (projectorOpen: boolean, stageOpen: boolean) => void;
  setSetlistPlayback: (ctx: SetlistPlaybackContext | null) => void;
  projectSlides: (
    source: "song" | "bible" | "alert",
    slides: PresentationSlide[],
    startIndex?: number,
    meta?: {
      songTitle?: string | null;
      songTone?: string | null;
      songTypeColor?: string | null;
      songIsMix?: boolean;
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
  setTransposeSemitones: (semitones: number) => void;
  setAutoplayActive: (active: boolean) => void;
  setAutoplayRemainingSeconds: (seconds: number | null) => void;
  setScrollRatio: (ratio: number) => void;
  addToQuickQueue: (song: { uuid: string; title: string }) => void;
  removeFromQuickQueue: (uuid: string) => void;
  clearQuickQueue: () => void;
  buildPayload: () => LiveProjectionPayload;
  broadcastNow: () => void;
}

export const useProjectionStore = create<ProjectionState>((set, get) => ({
  source: "none",
  slides: [],
  slideIndex: 0,
  panicMode: "screensaver",
  transposeSemitones: 0,
  songTitle: null,
  songTone: null,
  songTypeColor: null,
  songIsMix: false,
  preferences: DEFAULT_PREFERENCES,
  projectorOpen: false,
  stageOpen: false,
  autoplayActive: false,
  autoplayRemainingSeconds: null,
  scrollRatio: 0,
  quickQueue: [],
  customStyles: [],
  customStylesLoaded: false,
  maxCharsPerLine: 30,
  maxLinesPerSlide: 5,
  playMediaOnAllVisors: false,
  mediaOverlay: null,
  lowerThird: null,
  stageMessage: null,
  countdown: null,
  screensaverLogo: loadSavedScreensaverLogo(),
  songAudioState: null,
  songVideoState: null,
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
    const prevMedia = get().mediaOverlay;
    const keepMedia =
      prevMedia !== null &&
      source === "song" &&
      !prevMedia.songUuid.startsWith("channel:") &&
      slides.some(
        (s) =>
          s.id === `${prevMedia.songUuid}-cover` || s.id.startsWith(prevMedia.songUuid)
      );
    set({
      source,
      slides,
      slideIndex: clampedIndex,
      panicMode: "normal",
      scrollRatio: 0,
      songTitle: meta?.songTitle ?? null,
      songTone: meta?.songTone ?? null,
      songTypeColor: meta?.songTypeColor ?? null,
      songIsMix: meta?.songIsMix ?? false,
      transposeSemitones: meta?.transposeSemitones ?? get().transposeSemitones,
      mediaOverlay: keepMedia ? prevMedia : null,
      ...(meta?.preserveSetlistPlayback ? {} : { setlistPlayback: null }),
    });
    get().broadcastNow();
  },

  goToSlide: (index) => {
    const { slides } = get();
    if (slides.length === 0) return;
    const clamped = Math.max(0, Math.min(index, slides.length - 1));
    set({ slideIndex: clamped, panicMode: "normal", scrollRatio: 0 });
    get().broadcastNow();
  },

  nextSlide: () => {
    const { slides, slideIndex, preferences, setlistPlayback } = get();
    if (slides.length === 0) return;
    if (slideIndex + 1 < slides.length) {
      set({ slideIndex: slideIndex + 1, panicMode: "normal", scrollRatio: 0 });
      get().broadcastNow();
    } else if (
      setlistPlayback &&
      setlistPlayback.activeIndex + 1 < setlistPlayback.items.length
    ) {
      void setlistPlayback.onNavigateItem(setlistPlayback.activeIndex + 1, false);
    } else if (preferences.loopEnabled) {
      set({ slideIndex: 0, panicMode: "normal", scrollRatio: 0 });
      get().broadcastNow();
    } else {
      set({ autoplayActive: false });
    }
  },

  prevSlide: () => {
    const { slides, slideIndex, setlistPlayback } = get();
    if (slides.length === 0) return;
    if (slideIndex > 0) {
      set({ slideIndex: slideIndex - 1, panicMode: "normal", scrollRatio: 0 });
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
    const current = get().panicMode;
    set({ panicMode: current === mode ? "normal" : mode });
    get().broadcastNow();
  },

  clearScreen: () => {
    set({
      panicMode: "screensaver",
      slideIndex: 0,
      autoplayActive: false,
      mediaOverlay: null,
      setlistPlayback: null,
    });
    get().broadcastNow();
  },

  setTransposeSemitones: (semitones) => {
    const clamped = Math.max(-11, Math.min(11, semitones));
    set({ transposeSemitones: clamped });
    get().broadcastNow();
  },

  setAutoplayActive: (active) =>
    set({
      autoplayActive: active,
      ...(active ? {} : { autoplayRemainingSeconds: null }),
    }),

  setAutoplayRemainingSeconds: (seconds) => set({ autoplayRemainingSeconds: seconds }),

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
      mediaOverlay: state.mediaOverlay,
      lowerThird: state.lowerThird,
      stageMessage: state.stageMessage,
      countdown: state.countdown,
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
