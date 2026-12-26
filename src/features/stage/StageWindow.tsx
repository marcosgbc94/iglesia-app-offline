import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { setLocaleFromSync, toIntlLocale, useT } from "@/i18n";
import { DEFAULT_PREFERENCES } from "@/stores/useProjectionStore";
import { StageCanvas } from "@/features/stage/StageCanvas";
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

export const StageWindow: React.FC = () => {
  const { locale } = useT();
  const [payload, setPayload] = useState<LiveProjectionPayload>(INITIAL_PAYLOAD);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString(toIntlLocale(locale), { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    api
      .listenProjectionState((next) => {
        if (next.locale) {
          setLocaleFromSync(next.locale, next.customLocaleTree);
        }
        setPayload(next);
      })
      .then((fn) => {
        unlisten = fn;
        void api.requestProjectionSync();
      });
    return () => unlisten?.();
  }, []);

  // Exit fullscreen when Escape is pressed while this stage monitor window has focus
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

  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Date().toLocaleTimeString(toIntlLocale(locale), {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 10000);
    return () => window.clearInterval(id);
  }, [locale]);

  return (
    <div className="w-screen h-screen overflow-hidden">
      <StageCanvas payload={payload} clock={clock} />
    </div>
  );
};
