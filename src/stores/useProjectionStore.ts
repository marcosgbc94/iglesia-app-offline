import { create } from "zustand";
import { api } from "@/lib/tauriApi";
import type {
  LiveProjectionPayload,
  PresentationSlide,
  ProjectionPanicMode,
  ProjectorPreferences,
} from "@/types/models";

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
  updatedAt: new Date().toISOString(),
};

interface ProjectionState {
  source: "song" | "bible" | "none";
  slides: PresentationSlide[];
  slideIndex: number;
  panicMode: ProjectionPanicMode;
  transposeSemitones: number;
  songTitle: string | null;
  songTone: string | null;
  preferences: ProjectorPreferences;
  projectorOpen: boolean;
  stageOpen: boolean;
  autoplayActive: boolean;
  scrollRatio: number;
  quickQueue: { uuid: string; title: string }[];

  setPreferences: (prefs: ProjectorPreferences) => void;
  setDisplayStatus: (projectorOpen: boolean, stageOpen: boolean) => void;
  projectSlides: (
    source: "song" | "bible",
    slides: PresentationSlide[],
    startIndex?: number,
    meta?: { songTitle?: string | null; songTone?: string | null; transposeSemitones?: number }
  ) => void;
  goToSlide: (index: number) => void;
  nextSlide: () => void;
  prevSlide: () => void;
  setPanicMode: (mode: ProjectionPanicMode) => void;
  togglePanicMode: (mode: ProjectionPanicMode) => void;
  clearScreen: () => void;
  setTransposeSemitones: (semitones: number) => void;
  setAutoplayActive: (active: boolean) => void;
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
  preferences: DEFAULT_PREFERENCES,
  projectorOpen: false,
  stageOpen: false,
  autoplayActive: false,
  scrollRatio: 0,
  quickQueue: [],

  setPreferences: (prefs) => {
    set({ preferences: prefs });
    get().broadcastNow();
  },

  setDisplayStatus: (projectorOpen, stageOpen) => set({ projectorOpen, stageOpen }),

  projectSlides: (source, slides, startIndex = 0, meta) => {
    const clampedIndex = Math.max(0, Math.min(startIndex, Math.max(0, slides.length - 1)));
    set({
      source,
      slides,
      slideIndex: clampedIndex,
      panicMode: "normal",
      scrollRatio: 0,
      songTitle: meta?.songTitle ?? null,
      songTone: meta?.songTone ?? null,
      transposeSemitones: meta?.transposeSemitones ?? get().transposeSemitones,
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
    const { slides, slideIndex, preferences } = get();
    if (slides.length === 0) return;
    if (slideIndex + 1 < slides.length) {
      set({ slideIndex: slideIndex + 1, panicMode: "normal", scrollRatio: 0 });
      get().broadcastNow();
    } else if (preferences.loopEnabled) {
      set({ slideIndex: 0, panicMode: "normal", scrollRatio: 0 });
      get().broadcastNow();
    } else {
      set({ autoplayActive: false });
    }
  },

  prevSlide: () => {
    const { slides, slideIndex } = get();
    if (slides.length === 0) return;
    if (slideIndex > 0) {
      set({ slideIndex: slideIndex - 1, panicMode: "normal", scrollRatio: 0 });
      get().broadcastNow();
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
    set({ panicMode: "screensaver", autoplayActive: false });
    get().broadcastNow();
  },

  setTransposeSemitones: (semitones) => {
    const clamped = Math.max(-11, Math.min(11, semitones));
    set({ transposeSemitones: clamped });
    get().broadcastNow();
  },

  setAutoplayActive: (active) => set({ autoplayActive: active }),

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
      preferences: state.preferences,
    };
  },

  broadcastNow: () => {
    const payload = get().buildPayload();
    void api.broadcastProjectionState(payload);
  },
}));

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
  const preferences = useProjectionStore((s) => s.preferences);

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
    preferences,
  };
}
