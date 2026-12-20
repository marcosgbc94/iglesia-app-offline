import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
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
  const [payload, setPayload] = useState<LiveProjectionPayload>(INITIAL_PAYLOAD);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    api.listenProjectionState((next) => setPayload(next)).then((fn) => {
      unlisten = fn;
      void api.requestProjectionSync();
    });
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="w-screen h-screen overflow-hidden">
      <StageCanvas payload={payload} clock={clock} />
    </div>
  );
};
