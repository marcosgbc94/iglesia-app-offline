import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { setLocaleFromSync } from "@/i18n";
import { DEFAULT_PREFERENCES } from "@/stores/useProjectionStore";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import type { LiveProjectionPayload } from "@/types/models";

const INITIAL_PAYLOAD: LiveProjectionPayload = {
  source: "none",
  panicMode: "screensaver",
  currentSlide: null,
  nextSlide: null,
  slideIndex: 0,
  totalSlides: 0,
  transposeSemitones: 0,
  songTitle: null,
  songTone: null,
  preferences: DEFAULT_PREFERENCES,
};

export const ProjectorWindow: React.FC = () => {
  const [payload, setPayload] = useState<LiveProjectionPayload>(INITIAL_PAYLOAD);
  const [scrollRatio, setScrollRatio] = useState(0);
  const [cursorHidden, setCursorHidden] = useState(false);

  // Listen for live state updates and scroll sync from Operator window
  useEffect(() => {
    let unlistenState: (() => void) | undefined;
    let unlistenScroll: (() => void) | undefined;

    api.listenProjectionState((next) => {
      if (next.locale) {
        setLocaleFromSync(next.locale, next.customLocaleTree);
      }
      setPayload((prev) => {
        if (prev.currentSlide?.id !== next.currentSlide?.id || prev.slideIndex !== next.slideIndex) {
          setScrollRatio(0);
        }
        return next;
      });
    }).then((fn) => {
      unlistenState = fn;
      // Immediately ask the Operator window for the current live state
      void api.requestProjectionSync();
    });

    api.listenScrollSync((ratio) => {
      setScrollRatio(ratio);
    }).then((fn) => {
      unlistenScroll = fn;
    });

    return () => {
      unlistenState?.();
      unlistenScroll?.();
    };
  }, []);

  // Exit fullscreen when Escape is pressed while this external projector window has focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void api.exitCurrentWindowFullscreen().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // Auto-hide mouse cursor after 2.5s of inactivity (throttled for low-spec GPUs)
  useEffect(() => {
    let timer = window.setTimeout(() => setCursorHidden(true), 2500);
    let lastHandled = 0;
    const onMove = () => {
      const now = performance.now();
      if (now - lastHandled < 200) return;
      lastHandled = now;
      setCursorHidden((prev) => (prev ? false : prev));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setCursorHidden(true), 2500);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.clearTimeout(timer);
    };
  }, []);

  // Screen Wake Lock while projecting
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock?.request("screen").then((lock) => {
      wakeLock = lock;
    }).catch(() => {});
    return () => {
      wakeLock?.release().catch(() => {});
    };
  }, []);

  return (
    <div className={`w-screen h-screen overflow-hidden ${cursorHidden ? "cursor-none" : ""}`}>
      <ProjectionCanvas payload={payload} scrollRatio={scrollRatio} />
    </div>
  );
};
