import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { useI18nStore } from "@/i18n";
import { DEFAULT_PREFERENCES, useProjectionStore } from "@/stores/useProjectionStore";
import type { LiveProjectionPayload } from "@/types/models";

vi.mock("@tauri-apps/api/event", () => ({
  emit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/tauriApi", () => ({
  api: {
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
  },
}));

function makePayload(overrides: Partial<LiveProjectionPayload> = {}): LiveProjectionPayload {
  return {
    source: "song",
    panicMode: "normal",
    currentSlide: {
      id: "slide-1",
      kind: "lyric",
      section: "Estrofa 1",
      text: "Sublime gracia del Senor",
    },
    nextSlide: null,
    slideIndex: 0,
    totalSlides: 2,
    transposeSemitones: 0,
    songTitle: "Sublime Gracia",
    songTone: "G",
    preferences: DEFAULT_PREFERENCES,
    ...overrides,
  };
}

describe("LocalVisorStage controls & expanded mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useI18nStore.getState().setLocale("es");
    useProjectionStore.setState({
      songAudioState: {
        songUuid: "song-1",
        songTitle: "Sublime Gracia",
        filename: "Pista.mp3",
        playing: true,
        muted: false,
        currentTime: 1,
        duration: 120,
      },
      songVideoState: {
        songUuid: "song-1",
        kind: "video",
        label: "Fondo.mp4",
        active: true,
        playing: true,
        muted: false,
      },
      songYoutubeState: {
        songUuid: "song-1",
        kind: "youtube",
        label: "Video YT",
        active: false,
        playing: false,
        muted: false,
      },
    });
  });

  it("renders independent stop buttons only for active media and dispatches targeted stop commands", () => {
    const audioCmds: string[] = [];
    const videoCmds: string[] = [];
    const onAudio = (e: Event) => audioCmds.push((e as CustomEvent<string>).detail);
    const onVideo = (e: Event) => videoCmds.push((e as CustomEvent<string>).detail);
    window.addEventListener("himnario:song-audio-cmd", onAudio);
    window.addEventListener("himnario:song-video-cmd", onVideo);

    render(
      <LocalVisorStage
        mode="hymnal"
        payload={makePayload()}
        canPrev={false}
        canNext={true}
        canRestart={true}
        onPrev={vi.fn()}
        onRestart={vi.fn()}
        onNext={vi.fn()}
        isFavorite={false}
        onToggleFavorite={vi.fn()}
        onToggleAutoplay={vi.fn()}
        canRecordTimings={true}
        onToggleRecordTimings={vi.fn()}
      />
    );

    // Audio & Video are active -> their Stop buttons appear; YouTube is inactive -> no YouTube Stop button
    const stopAudioBtn = screen.getByRole("button", { name: /Detener audio/i });
    const stopVideoBtn = screen.getByRole("button", {
      name: /Detener video y volver a diapositivas/i,
    });
    expect(screen.queryByRole("button", { name: /Cerrar YouTube/i })).toBeNull();

    fireEvent.click(stopAudioBtn);
    expect(audioCmds).toEqual(["stop"]);
    expect(videoCmds).toEqual([]);

    fireEvent.click(stopVideoBtn);
    expect(videoCmds).toEqual(["stop"]);

    window.removeEventListener("himnario:song-audio-cmd", onAudio);
    window.removeEventListener("himnario:song-video-cmd", onVideo);
  });

  it("does not show song media controls in bible mode", () => {
    render(
      <LocalVisorStage
        mode="bible"
        payload={makePayload({ source: "bible" })}
        canPrev={false}
        canNext={true}
        canRestart={true}
        onPrev={vi.fn()}
        onRestart={vi.fn()}
        onNext={vi.fn()}
        isFavorite={false}
        onToggleFavorite={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: /Detener audio/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Pausar video/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Reproducir YouTube/i })).toBeNull();
  });

  it("opens and closes expanded visor overlay with high-z exit button", () => {
    render(
      <LocalVisorStage
        mode="hymnal"
        payload={makePayload()}
        canPrev={false}
        canNext={true}
        canRestart={true}
        onPrev={vi.fn()}
        onRestart={vi.fn()}
        onNext={vi.fn()}
        isFavorite={false}
        onToggleFavorite={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Agrandar visor/i }));
    const expandedOverlay = document.querySelector('[data-visor-expanded="true"]');
    expect(expandedOverlay).not.toBeNull();

    const exitButtons = screen.getAllByRole("button", { name: /Salir de pantalla grande/i });
    expect(exitButtons.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(exitButtons[0]);
    expect(document.querySelector('[data-visor-expanded="true"]')).toBeNull();
  });
});
