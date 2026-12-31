import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import esLocale from "@/i18n/locales/es.json";
import enLocale from "@/i18n/locales/en.json";
import {
  getActiveCustomLocaleTree,
  getCurrentLocale,
  MAX_CUSTOM_LOCALE_BYTES,
  parseCustomLocaleJson,
  setLocaleFromSync,
  tCurrent,
  toIntlLocale,
  useI18nStore,
  type TranslationTree,
} from "@/i18n";
import { formatLocalDateTime } from "@/lib/utils";
import { SHORTCUT_ACTIONS } from "@/stores/useShortcutsStore";
import { useProjectionStore, DEFAULT_PREFERENCES } from "@/stores/useProjectionStore";
import { useAppStore } from "@/stores/useAppStore";
import {
  ACCENT_PALETTES,
  LIVE_BAR_STYLES,
  SLIDE_TRANSITION_OPTIONS,
} from "@/lib/theme";
import {
  applyModuleStyleToPreferences,
  BUILTIN_STYLE_PRESETS,
} from "@/lib/visorStyles";
import { ShortcutsGuideDialog } from "@/components/live/ShortcutsGuideDialog";
import { AboutLegalDialog } from "@/components/legal/AboutLegalDialog";
import { StageCanvas } from "@/features/stage/StageCanvas";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import { ProjectorWindow } from "@/features/projector/ProjectorWindow";
import { StageWindow } from "@/features/stage/StageWindow";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { MediaOverlayPlayer } from "@/components/media/MediaOverlayPlayer";
import { SettingsWorkspace } from "@/features/settings/SettingsWorkspace";
import type {
  ChurchConfig,
  LiveMediaOverlay,
  LiveProjectionPayload,
  User,
} from "@/types/models";

const { projectionListeners, mockRequestProjectionSync } = vi.hoisted(() => ({
  projectionListeners: new Set<(payload: LiveProjectionPayload) => void>(),
  mockRequestProjectionSync: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/tauriApi", () => ({
  api: {
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
    listenProjectionState: vi.fn(async (cb: (payload: LiveProjectionPayload) => void) => {
      projectionListeners.add(cb);
      return () => {
        projectionListeners.delete(cb);
      };
    }),
    listenScrollSync: vi.fn(async () => () => {}),
    requestProjectionSync: mockRequestProjectionSync,
    loginUser: vi.fn(),
    resetAdminPassword: vi.fn(),
    exitApp: vi.fn().mockResolvedValue(undefined),
    listBibles: vi.fn().mockResolvedValue([]),
    listLanguages: vi.fn().mockResolvedValue([]),
    listAllUsers: vi.fn().mockResolvedValue([]),
    listChurchRoles: vi.fn().mockResolvedValue([]),
    listPeople: vi.fn().mockResolvedValue([]),
    getSetupStatus: vi.fn().mockResolvedValue({ initialized: true, church: null, users: [], cloudSyncEnabled: false }),
    listMonitors: vi.fn().mockResolvedValue([]),
    getMediaLibraryUsage: vi.fn().mockResolvedValue(["", 0]),
    listSystemParameters: vi.fn().mockResolvedValue([]),
    getRemoteServerStatus: vi.fn().mockResolvedValue({
      running: false,
      port: 8765,
      url: null,
      stageUrl: null,
      pinEnabled: false,
    }),
    getLogsInfo: vi.fn().mockResolvedValue({
      logsDir: "",
      currentLogFile: "",
      totalFiles: 0,
      recentLines: [],
    }),
    getAutoBackupStatus: vi.fn().mockResolvedValue({
      enabled: false,
      interval: "diario",
      retention: 5,
      directory: "",
      lastBackupAt: null,
      backupCount: 0,
      totalBytes: 0,
      latestFile: null,
    }),
    savePreferences: vi.fn().mockResolvedValue(undefined),
    saveKeyboardShortcuts: vi.fn().mockResolvedValue(undefined),
    listKeyboardShortcuts: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn().mockResolvedValue(null),
  save: vi.fn().mockResolvedValue(null),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn().mockResolvedValue(""),
  writeTextFile: vi.fn().mockResolvedValue(undefined),
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

function assertNoBrokenTranslationTokens(container: HTMLElement) {
  const text = container.textContent ?? "";
  expect(text).not.toMatch(/\[missing/i);
  expect(text).not.toMatch(
    /\b(?:shortcutsGuide|legal|stageCanvas|projectionCanvas|authExtra|ui|shortcuts|common|settingsShortcuts)\.[a-zA-Z0-9_]+\b/
  );
}

function installMemoryStorage(): { store: Map<string, string>; restore: () => void } {
  const store = new Map<string, string>();
  const originalDesc = Object.getOwnPropertyDescriptor(window, "localStorage");
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: mockStorage,
  });
  return {
    store,
    restore: () => {
      if (originalDesc) {
        Object.defineProperty(window, "localStorage", originalDesc);
      } else {
        delete (window as unknown as Record<string, unknown>).localStorage;
      }
    },
  };
}

function makeBasePayload(overrides: Partial<LiveProjectionPayload> = {}): LiveProjectionPayload {
  return {
    source: "none",
    panicMode: "normal",
    currentSlide: null,
    nextSlide: null,
    slideIndex: 0,
    totalSlides: 0,
    transposeSemitones: 0,
    songTitle: null,
    songTone: null,
    preferences: DEFAULT_PREFERENCES,
    ...overrides,
  };
}

describe("Runtime localization, multi-window sync, and dynamic locale switching", () => {
  afterEach(() => {
    projectionListeners.clear();
    act(() => {
      useI18nStore.setState({ customLocales: {} });
      useI18nStore.getState().setLocale("es");
      useAppStore.setState({
        activeUser: null,
        church: null,
        requestedSettingsSection: null,
        breadcrumbSubLabel: null,
      });
      useProjectionStore.setState({
        source: "none",
        slides: [],
        slideIndex: 0,
        panicMode: "screensaver",
        transposeSemitones: 0,
        songTitle: null,
        songTone: null,
        mediaOverlay: null,
        lowerThird: null,
        stageMessage: null,
        countdown: null,
        screensaverLogo: null,
        setlistPlayback: null,
      });
    });
    window.localStorage?.clear?.();
  });

  describe("1. Multi-window sync & custom locale round-trip", () => {
    it("exports getTemplateJson('en') and ('es') and round-trips cloned custom codes without truncation", () => {
      for (const [baseCode, customCode, sourceTree] of [
        ["en", "en_custom", enLocale as Record<string, Record<string, unknown>>],
        ["es", "es_custom", esLocale as Record<string, Record<string, unknown>>],
      ] as const) {
        const exported = useI18nStore.getState().getTemplateJson(baseCode);
        const parsedExport = JSON.parse(exported) as Record<string, unknown>;
        parsedExport._meta = {
          code: customCode,
          name: `${baseCode.toUpperCase()} Custom`,
          nativeName: `${baseCode.toUpperCase()} Custom`,
        };
        const rawCustomJson = JSON.stringify(parsedExport, null, 2);
        const byteLen = new TextEncoder().encode(rawCustomJson).length;
        expect(byteLen).toBeLessThanOrEqual(MAX_CUSTOM_LOCALE_BYTES);

        const { tree, keyCount } = parseCustomLocaleJson(rawCustomJson);
        expect(tree._meta.code).toBe(customCode);
        expect(tree._meta.isBuiltin).toBe(false);

        let expectedCount = 0;
        for (const [section, bucket] of Object.entries(sourceTree)) {
          if (section === "_meta") continue;
          const parsedBucket = tree[section] as Record<string, string> | undefined;
          expect(parsedBucket, `Missing section ${section}`).toBeDefined();
          for (const [key, val] of Object.entries(bucket)) {
            expectedCount += 1;
            expect(
              parsedBucket?.[key],
              `Key ${section}.${key} truncated or missing after round-trip`
            ).toBe(val);
          }
        }
        expect(keyCount).toBe(expectedCount);
      }
    });

    it("includes locale and customLocaleTree in buildPayload() and syncs ProjectorWindow & StageWindow without touching localStorage", () => {
      const { store, restore } = installMemoryStorage();
      const setItemSpy = vi.spyOn(window.localStorage, "setItem");
      try {

        act(() => {
          useI18nStore.getState().setLocale("en");
        });
        const builtInPayload = useProjectionStore.getState().buildPayload();
        expect(builtInPayload.locale).toBe("en");
        expect(builtInPayload.customLocaleTree).toBeNull();

        // Import a custom locale pack and verify buildPayload carries customLocaleTree
        const rawCustom = useI18nStore.getState().getTemplateJson("en");
        const customObj = JSON.parse(rawCustom) as Record<string, Record<string, unknown>>;
        customObj._meta = { code: "en_custom", name: "English Custom", nativeName: "English Custom" };
        customObj.common.endMarker = "FINISH";
        customObj.stageCanvas.waitingForSong = "Custom stage standby...";
        act(() => {
          useI18nStore.getState().importLocaleJson(JSON.stringify(customObj));
        });
        const customPayload = useProjectionStore.getState().buildPayload();
        expect(customPayload.locale).toBe("en_custom");
        expect(customPayload.customLocaleTree?._meta.code).toBe("en_custom");
        expect(getActiveCustomLocaleTree()?._meta.code).toBe("en_custom");

        // Reset to Spanish & clear storage before testing sync reception
        act(() => {
          useI18nStore.setState({ customLocales: {} });
          useI18nStore.getState().setLocale("es");
        });
        store.clear();
        setItemSpy.mockClear();

        render(<ProjectorWindow />);
        render(<StageWindow />);
        expect(projectionListeners.size).toBe(2);

        // 1) Sync built-in English payload from Operator (song end slide + waiting stage)
        act(() => {
          const endPayload = makeBasePayload({
            source: "song",
            panicMode: "normal",
            locale: "en",
            customLocaleTree: null,
            currentSlide: { id: "end-1", kind: "end", text: "FIN" },
          });
          projectionListeners.forEach((cb) => cb(endPayload));
        });

        expect(getCurrentLocale()).toBe("en");
        expect(screen.getByText("END")).toBeInTheDocument();
        expect(screen.getByText("Standby")).toBeInTheDocument();
        expect(setItemSpy).not.toHaveBeenCalled();
        expect(store.size).toBe(0);

        // 2) Sync custom locale tree payload in memory without touching localStorage
        act(() => {
          const customEndPayload = makeBasePayload({
            source: "song",
            panicMode: "normal",
            locale: "en_custom",
            customLocaleTree: customPayload.customLocaleTree,
            currentSlide: { id: "end-2", kind: "end", text: "FIN" },
          });
          projectionListeners.forEach((cb) => cb(customEndPayload));
        });

        expect(getCurrentLocale()).toBe("en_custom");
        expect(screen.getByText("FINISH")).toBeInTheDocument();

        act(() => {
          const idleCustomPayload = makeBasePayload({
            source: "none",
            panicMode: "normal",
            locale: "en_custom",
            customLocaleTree: customPayload.customLocaleTree,
            currentSlide: null,
          });
          projectionListeners.forEach((cb) => cb(idleCustomPayload));
        });
        expect(screen.getByText("Custom stage standby...")).toBeInTheDocument();
        expect(setItemSpy).not.toHaveBeenCalled();
        expect(store.size).toBe(0);

        // 3) Sync back to Spanish
        act(() => {
          const esPayload = makeBasePayload({
            source: "song",
            panicMode: "normal",
            locale: "es",
            customLocaleTree: null,
            currentSlide: { id: "end-3", kind: "end", text: "FIN" },
          });
          projectionListeners.forEach((cb) => cb(esPayload));
        });
        expect(getCurrentLocale()).toBe("es");
        expect(screen.getAllByText("FIN").length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText("En espera")).toBeInTheDocument();

        act(() => {
          const idleEsPayload = makeBasePayload({
            source: "none",
            panicMode: "normal",
            locale: "es",
            customLocaleTree: null,
            currentSlide: null,
          });
          projectionListeners.forEach((cb) => cb(idleEsPayload));
        });
        expect(screen.getByText("Esperando canción del Himnario...")).toBeInTheDocument();
        expect(setItemSpy).not.toHaveBeenCalled();
        expect(store.size).toBe(0);
      } finally {
        setItemSpy.mockRestore();
        restore();
      }
    });

    it("handles non-BCP-47 custom codes like 'en_custom' and 'church_1' safely in toIntlLocale, StageWindow, ProjectionCanvas clock, and formatLocalDateTime", () => {
      expect(toIntlLocale("en")).toBe("en");
      expect(toIntlLocale("es")).toBe("es");
      expect(toIntlLocale("")).toBeUndefined();
      expect(toIntlLocale(undefined)).toBeUndefined();
      expect(toIntlLocale("123")).toBeUndefined();
      expect(toIntlLocale("church_1")).toBeUndefined();

      for (const code of ["en_custom", "es_mx", "pt_br", "church_1", "123"] as const) {
        const safe = toIntlLocale(code);
        expect(() => new Date().toLocaleTimeString(safe, { hour: "2-digit", minute: "2-digit" })).not.toThrow();
        expect(() => new Intl.DateTimeFormat(safe, { hour: "2-digit", minute: "2-digit" }).format(new Date())).not.toThrow();
        expect(() => "a".localeCompare("b", safe)).not.toThrow();
      }

      const baseTemplate = JSON.parse(useI18nStore.getState().getTemplateJson("en")) as Record<
        string,
        Record<string, unknown>
      >;
      const churchTree: TranslationTree = {
        ...(baseTemplate as unknown as TranslationTree),
        _meta: {
          code: "church_1",
          name: "Church 1",
          nativeName: "Church 1",
          version: 1,
          isBuiltin: false,
        },
        common: {
          ...(baseTemplate.common as Record<string, string>),
          endMarker: "CHURCH_END",
        },
        stageCanvas: {
          ...(baseTemplate.stageCanvas as Record<string, string>),
          waitingForSong: "Church 1 stage ready",
        },
      };

      // Verify formatLocalDateTime under both "en_custom" and "church_1"
      act(() => {
        setLocaleFromSync("en_custom", {
          ...churchTree,
          _meta: { ...churchTree._meta, code: "en_custom" },
        });
      });
      expect(() => formatLocalDateTime("2026-01-15T14:30:00.000Z")).not.toThrow();

      act(() => {
        setLocaleFromSync("church_1", churchTree);
      });
      expect(() => formatLocalDateTime("2026-01-15T14:30:00.000Z")).not.toThrow();

      // Verify StageWindow and ProjectionCanvas clock mode render without RangeError under "church_1"
      render(<StageWindow />);
      act(() => {
        const payload = makeBasePayload({
          source: "none",
          panicMode: "normal",
          locale: "church_1",
          customLocaleTree: churchTree,
          currentSlide: null,
        });
        projectionListeners.forEach((cb) => cb(payload));
      });
      expect(screen.getByText("Church 1 stage ready")).toBeInTheDocument();

      render(
        <ProjectionCanvas
          payload={makeBasePayload({
            panicMode: "screensaver",
            locale: "church_1",
            customLocaleTree: churchTree,
            countdown: {
              active: true,
              mode: "clock",
              label: "Church 1 Clock",
              targetEpochMs: Date.now() + 60000,
              use24Hour: true,
            },
          })}
        />
      );
      expect(screen.getByText("Church 1 Clock")).toBeInTheDocument();
      expect(screen.getAllByText(/\d{1,2}:\d{2}/).length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("2. Dynamic locale switching on module-level constants & components", () => {
    it("filters SHORTCUT_ACTIONS cleanly in ShortcutsGuideDialog and SettingsWorkspace logic and switches dynamically (en <-> es)", async () => {
      const navActions = SHORTCUT_ACTIONS.filter((a) => a.category === "navigation");
      const liveActions = SHORTCUT_ACTIONS.filter((a) => a.category === "live");
      expect(navActions.length).toBeGreaterThan(0);
      expect(liveActions.length).toBeGreaterThan(0);
      expect(navActions.length + liveActions.length).toBe(SHORTCUT_ACTIONS.length);

      // Verify all module-level labelKey/descriptionKey arrays resolve in both en and es
      for (const localeCode of ["en", "es"] as const) {
        act(() => {
          useI18nStore.getState().setLocale(localeCode);
        });
        for (const a of SHORTCUT_ACTIONS) {
          expect(tCurrent(a.labelKey)).not.toBe(a.labelKey);
          expect(tCurrent(a.descriptionKey)).not.toBe(a.descriptionKey);
        }
        for (const s of LIVE_BAR_STYLES) {
          expect(tCurrent(s.labelKey)).not.toBe(s.labelKey);
        }
        for (const p of ACCENT_PALETTES) {
          expect(tCurrent(p.labelKey)).not.toBe(p.labelKey);
        }
        for (const tr of SLIDE_TRANSITION_OPTIONS) {
          expect(tCurrent(tr.labelKey)).not.toBe(tr.labelKey);
          expect(tCurrent(tr.descriptionKey)).not.toBe(tr.descriptionKey);
        }
        for (const pr of BUILTIN_STYLE_PRESETS) {
          expect(tCurrent(pr.labelKey)).not.toBe(pr.labelKey);
        }
      }

      // Render ShortcutsGuideDialog under "en"
      act(() => {
        useI18nStore.getState().setLocale("en");
      });
      const guideRender = render(
        <ShortcutsGuideDialog
          open={true}
          onOpenChange={() => {}}
          onOpenShortcutsSettings={() => {}}
        />
      );

      expect(screen.getByText("Keyboard shortcuts quick guide")).toBeInTheDocument();
      expect(screen.getByText("System-wide")).toBeInTheDocument();
      expect(screen.getByText("Search & Navigation")).toBeInTheDocument();
      expect(screen.getByText("Live Projection")).toBeInTheDocument();
      expect(screen.getByText("Focus search")).toBeInTheDocument();
      expect(screen.getByText("Blackout")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Customize shortcuts/i })).toBeInTheDocument();
      expect(screen.queryByText("Búsqueda y Navegación")).not.toBeInTheDocument();
      expect(screen.queryByText("Proyección en Vivo")).not.toBeInTheDocument();
      assertNoBrokenTranslationTokens(document.body);

      // Switch to "es" while mounted
      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("Guía rápida de atajos de teclado")).toBeInTheDocument();
      expect(screen.getByText("Búsqueda y Navegación")).toBeInTheDocument();
      expect(screen.getByText("Proyección en Vivo")).toBeInTheDocument();
      expect(screen.getByText("Enfocar buscador")).toBeInTheDocument();
      expect(screen.getByText("Negro total (Blackout)")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(document.body);
      guideRender.unmount();

      // Verify SettingsWorkspace shortcut section filtering & live locale switching
      act(() => {
        useI18nStore.getState().setLocale("en");
        useAppStore.getState().setSession(
          {
            uuid: "u-admin",
            username: "admin",
            displayName: "Admin",
            role: "Administrator",
            isChurchAccount: false,
            hasPassword: true,
            active: true,
            updatedAt: new Date().toISOString(),
          },
          { uuid: "c1", name: "Grace Church", updatedAt: new Date().toISOString() }
        );
        useAppStore.getState().openSettingsSection("shortcuts");
      });

      const settingsRender = render(<SettingsWorkspace />);
      await waitFor(() => {
        expect(screen.getAllByText(String(navActions.length)).length).toBeGreaterThanOrEqual(1);
      });
      expect(screen.getAllByText(String(liveActions.length)).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Search & Navigation").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Live Projection").length).toBeGreaterThan(0);
      assertNoBrokenTranslationTokens(settingsRender.container);

      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getAllByText("Búsqueda y Navegación").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Proyección en Vivo").length).toBeGreaterThan(0);
      assertNoBrokenTranslationTokens(settingsRender.container);
    });

    it("renders AboutLegalDialog across all tabs in English and switches cleanly to Spanish", () => {
      act(() => {
        useI18nStore.getState().setLocale("en");
      });

      render(<AboutLegalDialog open={true} onOpenChange={() => {}} />);

      expect(
        screen.getByText("Project information, legal terms, privacy policy, and acknowledgments.")
      ).toBeInTheDocument();
      expect(screen.getByText("Non-profit project")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Got it" })).toBeInTheDocument();

      const enTabs: Array<{ button: string; heading: string; leakCheck: string }> = [
        { button: "Terms", heading: "Terms and Conditions of Use", leakCheck: "Términos" },
        { button: "Privacy", heading: "Privacy Policy", leakCheck: "Privacidad" },
        { button: "Licenses", heading: "Licenses & Intellectual Property", leakCheck: "Licencias" },
        { button: "Credits", heading: "Acknowledgments", leakCheck: "Agradecimientos" },
        { button: "About", heading: "Non-profit project", leakCheck: "Proyecto sin fines de lucro" },
      ];

      for (const tab of enTabs) {
        fireEvent.click(screen.getByRole("tab", { name: tab.button }));
        expect(screen.getByText(tab.heading)).toBeInTheDocument();
        expect(screen.queryByText(tab.leakCheck)).not.toBeInTheDocument();
        assertNoBrokenTranslationTokens(document.body);
      }

      // Switch to Spanish dynamically and verify tabs + active body update
      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("Proyecto sin fines de lucro")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Entendido" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("tab", { name: "Agradecimientos" }));
      expect(screen.getByText("Agradecimientos", { selector: "h3" })).toBeInTheDocument();
      assertNoBrokenTranslationTokens(document.body);
    });

    it("renders StageCanvas across idle, alert, bible, song, and end states in English and switches to Spanish", () => {
      act(() => {
        useI18nStore.getState().setLocale("en");
      });

      const stagePreferences = applyModuleStyleToPreferences(
        DEFAULT_PREFERENCES,
        "hymnal",
        "stage",
        {
          showStageNextSlide: true,
          showStageTone: true,
          showStageChords: true,
          showStageClock: true,
        }
      );

      const { container, rerender } = render(
        <StageCanvas
          payload={makeBasePayload({
            source: "none",
            currentSlide: null,
            preferences: stagePreferences,
          })}
          clock="10:30"
        />
      );
      expect(screen.getByText("Standby")).toBeInTheDocument();
      expect(screen.getByText("Waiting for a Hymnal song...")).toBeInTheDocument();
      expect(screen.getByText("End of presentation")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Alert state
      rerender(
        <StageCanvas
          payload={makeBasePayload({
            source: "alert",
            currentSlide: { id: "a1", kind: "alert", title: "Parking", text: "Move car" },
            preferences: stagePreferences,
          })}
          clock="10:31"
        />
      );
      expect(screen.getByText("Alert on screen")).toBeInTheDocument();
      expect(screen.getByText("Alert in projection")).toBeInTheDocument();
      expect(screen.getByText("Stage monitor displays Hymnal songs only")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Scripture state
      rerender(
        <StageCanvas
          payload={makeBasePayload({
            source: "bible",
            currentSlide: { id: "b1", kind: "bible", title: "John 3:16", text: "For God so loved" },
            preferences: stagePreferences,
          })}
          clock="10:32"
        />
      );
      expect(screen.getByText("Bible reading on screen")).toBeInTheDocument();
      expect(screen.getByText("Bible reading in projection")).toBeInTheDocument();
      expect(screen.getByText("Stage monitor displays Hymnal songs only")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Song state with next slide, setlist item, booth message
      rerender(
        <StageCanvas
          payload={makeBasePayload({
            source: "song",
            songTitle: "Amazing Grace",
            songTone: "G",
            currentSlide: {
              id: "s1",
              kind: "lyric",
              section: "Verse 1",
              text: "Amazing grace",
              chordText: "[G]Amazing grace",
            },
            nextSlide: {
              id: "s2",
              kind: "lyric",
              section: "Chorus",
              text: "How sweet the sound",
            },
            nextSetlistItem: { title: "Holy Holy Holy", tone: "D", itemType: "song" },
            stageMessage: { active: true, text: "Repeat chorus" },
            preferences: stagePreferences,
          })}
          clock="10:33"
        />
      );
      expect(screen.getByText("Key: G")).toBeInTheDocument();
      expect(screen.getByText("Next — Chorus")).toBeInTheDocument();
      expect(screen.getByText("Up next:")).toBeInTheDocument();
      expect(screen.getByText("Booth")).toBeInTheDocument();
      expect(screen.getByText("Repeat chorus")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Switch to Spanish dynamically on song state
      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("Tono: G")).toBeInTheDocument();
      expect(screen.getByText("Siguiente — Chorus")).toBeInTheDocument();
      expect(screen.getByText("Próximo:")).toBeInTheDocument();
      expect(screen.getByText("Cabina")).toBeInTheDocument();

      // End state (no nextSlide) in Spanish then English
      rerender(
        <StageCanvas
          payload={makeBasePayload({
            source: "song",
            songTitle: "Amazing Grace",
            currentSlide: { id: "s2", kind: "lyric", text: "How sweet the sound" },
            nextSlide: null,
            preferences: stagePreferences,
          })}
          clock="10:34"
        />
      );
      expect(screen.getByText("Fin de la presentación")).toBeInTheDocument();
      act(() => {
        useI18nStore.getState().setLocale("en");
      });
      expect(screen.getByText("End of presentation")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);
    });

    it("renders ProjectionCanvas clock, countdown finish, screensaver logo, and song END marker in English and Spanish", () => {
      act(() => {
        useI18nStore.getState().setLocale("en");
      });

      // Clock + center logo hidden by clock, top-left logo visible
      const { container, rerender } = render(
        <ProjectionCanvas
          payload={makeBasePayload({
            panicMode: "screensaver",
            screensaverLogo: {
              dataUrl: "data:image/png;base64,iVBORw0KGgo=",
              position: "top-left",
            },
            countdown: {
              active: true,
              mode: "clock",
              label: "Worship Service",
              targetEpochMs: Date.now() + 60000,
              use24Hour: true,
            },
          })}
        />
      );
      expect(screen.getByText("Worship Service")).toBeInTheDocument();
      expect(screen.getByText(/\d{1,2}:\d{2}/)).toBeInTheDocument();
      expect(screen.getByAltText("Church logo")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Countdown finish default message
      rerender(
        <ProjectionCanvas
          payload={makeBasePayload({
            panicMode: "screensaver",
            countdown: {
              active: true,
              mode: "countdown",
              label: "Starting",
              targetEpochMs: Date.now() - 10_000,
              finishAction: "show_message",
              finishMessage: "",
            },
          })}
        />
      );
      expect(screen.getByText("Welcome!")).toBeInTheDocument();

      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("¡Bienvenidos!")).toBeInTheDocument();

      // Song END marker
      act(() => {
        useI18nStore.getState().setLocale("en");
      });
      rerender(
        <ProjectionCanvas
          payload={makeBasePayload({
            panicMode: "normal",
            source: "song",
            currentSlide: { id: "end-1", kind: "end", text: "FIN" },
          })}
        />
      );
      expect(screen.getByText("END")).toBeInTheDocument();

      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("FIN")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);
    });

    it("renders LoginScreen in English and switches dynamically to Spanish", () => {
      const church: ChurchConfig = {
        uuid: "ch-1",
        name: "First Baptist Church",
        updatedAt: new Date().toISOString(),
      };
      const users: User[] = [
        {
          uuid: "u-church",
          username: "iglesia",
          displayName: "My Church",
          role: "Viewer",
          isChurchAccount: true,
          hasPassword: false,
          active: true,
          updatedAt: new Date().toISOString(),
        },
        {
          uuid: "u-admin",
          username: "admin",
          displayName: "Admin User",
          role: "Administrator",
          isChurchAccount: false,
          hasPassword: true,
          active: true,
          updatedAt: new Date().toISOString(),
        },
        {
          uuid: "u-editor",
          username: "editor",
          displayName: "Editor User",
          role: "Editor",
          isChurchAccount: false,
          hasPassword: true,
          active: true,
          updatedAt: new Date().toISOString(),
        },
      ];

      act(() => {
        useI18nStore.getState().setLocale("en");
      });
      const { container } = render(
        <LoginScreen church={church} users={users} onLoggedIn={() => {}} />
      );

      expect(screen.getByText("Select your user to operate or project")).toBeInTheDocument();
      expect(screen.getByText("Shared Account")).toBeInTheDocument();
      expect(screen.getByText("Administrator")).toBeInTheDocument();
      expect(screen.getByText("Editor")).toBeInTheDocument();
      expect(screen.getByText(/No password/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
      expect(screen.getByText("Forgot your administrator password?")).toBeInTheDocument();

      // Click Admin User to reveal password input
      fireEvent.click(screen.getByText("Admin User"));
      expect(screen.getByPlaceholderText("Password for Admin User")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      // Switch to recovery mode in English, then toggle to Spanish
      fireEvent.click(screen.getByText("Forgot your administrator password?"));
      expect(screen.getByText("Offline Administrator Recovery")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reset Password" })).toBeInTheDocument();

      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("Recuperación Offline de Administrador")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Restablecer Contraseña" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(screen.getByText("Selecciona tu usuario para operar o proyectar")).toBeInTheDocument();
      expect(screen.getByText("Cuenta Común")).toBeInTheDocument();
      expect(screen.getByText("Administrador")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);
    });

    it("renders MediaOverlayPlayer standby states in English and switches dynamically to Spanish", () => {
      const baseOverlay: LiveMediaOverlay = {
        songUuid: "s1",
        kind: "video",
        url: "file:///video.mp4",
        label: "Background Loop.mp4",
        playing: true,
        muted: false,
        volume: 1,
        currentTime: 0,
        seekVersion: 0,
        playOnAllVisors: false,
        externalProjectorOpen: true,
      };

      act(() => {
        useI18nStore.getState().setLocale("en");
      });
      const { container, rerender } = render(
        <MediaOverlayPlayer overlay={baseOverlay} visorTarget="internal" />
      );

      expect(screen.getByText("Playing on external projector")).toBeInTheDocument();
      expect(screen.getByText("Background Loop.mp4")).toBeInTheDocument();
      expect(
        screen.getByText("Internal preview paused to save performance (configurable in Parameters).")
      ).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);

      rerender(
        <MediaOverlayPlayer overlay={{ ...baseOverlay, playing: false }} visorTarget="internal" />
      );
      expect(screen.getByText("Paused on external projector")).toBeInTheDocument();

      act(() => {
        useI18nStore.getState().setLocale("es");
      });
      expect(screen.getByText("Pausado en visor externo")).toBeInTheDocument();
      expect(
        screen.getByText("Visor interno pausado para ahorrar rendimiento (configurable en Parámetros).")
      ).toBeInTheDocument();

      rerender(
        <MediaOverlayPlayer overlay={{ ...baseOverlay, playing: true }} visorTarget="internal" />
      );
      expect(screen.getByText("Reproduciendo en visor externo")).toBeInTheDocument();
      assertNoBrokenTranslationTokens(container);
    });
  });
});
