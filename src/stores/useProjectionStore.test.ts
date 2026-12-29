import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/tauriApi";
import { useProjectionStore } from "@/stores/useProjectionStore";

vi.mock("@/lib/tauriApi", () => ({
  api: {
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("useProjectionStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProjectionStore.setState({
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
      autoplayActive: false,
      autoplayRemainingSeconds: null,
      scrollRatio: 0,
      quickQueue: [],
      mediaOverlay: null,
      songAudioState: null,
      songVideoState: null,
      songYoutubeState: null,
      setlistPlayback: null,
    });
  });

  it("navigates slides and toggles panic modes cleanly", () => {
    const store = useProjectionStore.getState();
    store.projectSlides("song", [
      { id: "1", kind: "cover", text: "Título" },
      { id: "2", kind: "lyric", text: "Estrofa 1" },
      { id: "3", kind: "end", text: "FIN" },
    ]);

    expect(useProjectionStore.getState().panicMode).toBe("normal");
    expect(useProjectionStore.getState().slideIndex).toBe(0);

    useProjectionStore.getState().nextSlide();
    expect(useProjectionStore.getState().slideIndex).toBe(1);

    useProjectionStore.getState().togglePanicMode("blackout");
    expect(useProjectionStore.getState().panicMode).toBe("blackout");

    useProjectionStore.getState().togglePanicMode("blackout");
    expect(useProjectionStore.getState().panicMode).toBe("normal");

    useProjectionStore.getState().clearScreen();
    expect(useProjectionStore.getState().panicMode).toBe("screensaver");
    expect(useProjectionStore.getState().source).toBe("none");
    expect(useProjectionStore.getState().slides).toHaveLength(0);
    expect(useProjectionStore.getState().songTitle).toBeNull();

    // Toggling blackout/clear_text after clearScreen must never resurrect the closed song
    useProjectionStore.getState().togglePanicMode("blackout");
    expect(useProjectionStore.getState().panicMode).toBe("blackout");
    expect(useProjectionStore.getState().slides).toHaveLength(0);
    useProjectionStore.getState().togglePanicMode("blackout");
    expect(useProjectionStore.getState().panicMode).toBe("screensaver");
    expect(useProjectionStore.getState().source).toBe("none");
  });

  it("manages temporary quick queue without duplicates", () => {
    useProjectionStore.getState().addToQuickQueue({ uuid: "s1", title: "Canción 1" });
    useProjectionStore.getState().addToQuickQueue({ uuid: "s1", title: "Canción 1" });
    expect(useProjectionStore.getState().quickQueue).toHaveLength(1);

    useProjectionStore.getState().removeFromQuickQueue("s1");
    expect(useProjectionStore.getState().quickQueue).toHaveLength(0);
  });

  it("clears external visor, bottom bar state, media, and quick queue when the live song is deleted", () => {
    const store = useProjectionStore.getState();
    store.addToQuickQueue({ uuid: "song-1", title: "Sublime Gracia" });
    store.addToQuickQueue({ uuid: "song-2", title: "Otra Canción" });
    store.projectSlides(
      "song",
      [
        { id: "song-1-cover", kind: "cover", title: "Sublime Gracia", text: "Sublime Gracia" },
        { id: "slide-a", kind: "lyric", title: "Sublime Gracia", text: "Sublime gracia del Señor" },
        { id: "song-1-end", kind: "end", title: "Sublime Gracia", text: "FIN" },
      ],
      1,
      {
        songUuid: "song-1",
        songTitle: "Sublime Gracia",
        songTone: "G",
        songTypeColor: "#3b82f6",
        songIsMix: true,
      }
    );
    store.setAutoplayActive(true);
    store.setAutoplayRemainingSeconds(5);
    store.setMediaOverlay({
      songUuid: "song-1",
      kind: "video",
      url: "asset://video.mp4",
      label: "video.mp4",
      playing: true,
      muted: false,
      volume: 1,
      currentTime: 12,
      seekVersion: 1,
      playOnAllVisors: false,
      externalProjectorOpen: true,
    });
    store.setSongAudioState({
      songUuid: "song-1",
      songTitle: "Sublime Gracia",
      filename: "pista.mp3",
      playing: true,
      muted: false,
      currentTime: 20,
      duration: 180,
    });
    store.setSongVideoState({
      songUuid: "song-1",
      kind: "video",
      label: "video.mp4",
      active: true,
      playing: true,
      muted: false,
    });
    store.setSongYoutubeState({
      songUuid: "song-1",
      kind: "youtube",
      label: "YouTube Title",
      active: false,
      playing: false,
      muted: false,
    });

    vi.mocked(api.broadcastProjectionState).mockClear();

    useProjectionStore.getState().clearDeletedSongs(["song-1"]);

    const next = useProjectionStore.getState();
    expect(next.source).toBe("none");
    expect(next.slides).toEqual([]);
    expect(next.slideIndex).toBe(0);
    expect(next.panicMode).toBe("screensaver");
    expect(next.songUuid).toBeNull();
    expect(next.songTitle).toBeNull();
    expect(next.songTone).toBeNull();
    expect(next.songTypeColor).toBeNull();
    expect(next.songIsMix).toBe(false);
    expect(next.autoplayActive).toBe(false);
    expect(next.autoplayRemainingSeconds).toBeNull();
    expect(next.mediaOverlay).toBeNull();
    expect(next.songAudioState).toBeNull();
    expect(next.songVideoState).toBeNull();
    expect(next.songYoutubeState).toBeNull();
    expect(next.quickQueue).toEqual([{ uuid: "song-2", title: "Otra Canción" }]);

    expect(api.broadcastProjectionState).toHaveBeenCalledTimes(1);
    expect(api.broadcastProjectionState).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "none",
        panicMode: "screensaver",
        currentSlide: null,
        nextSlide: null,
        totalSlides: 0,
        songTitle: null,
        mediaOverlay: null,
      })
    );
  });

  it("clears note songs (without cover/end slide IDs) and prevents resurrecting deleted slides", () => {
    const store = useProjectionStore.getState();
    store.projectSlides(
      "song",
      [{ id: "opaque-slide-uuid", kind: "note", title: "Nota", text: "Anuncio importante" }],
      0,
      { songUuid: "note-song-1", songTitle: "Nota" }
    );
    store.setPanicMode("blackout");

    useProjectionStore.getState().clearDeletedSongs(["note-song-1"]);

    expect(useProjectionStore.getState().source).toBe("none");
    expect(useProjectionStore.getState().slides).toEqual([]);
    expect(useProjectionStore.getState().panicMode).toBe("screensaver");

    // Subsequent navigation cannot bring the deleted song back
    useProjectionStore.getState().nextSlide();
    useProjectionStore.getState().goToSlide(0);
    expect(useProjectionStore.getState().source).toBe("none");
    expect(useProjectionStore.getState().slides).toEqual([]);
    expect(useProjectionStore.getState().panicMode).toBe("screensaver");
  });

  it("does not interrupt another live song when deleting a different song, but prunes setlist/queue", () => {
    const store = useProjectionStore.getState();
    store.setSetlistPlayback({
      setlistUuid: "sl-1",
      setlistName: "Domingo",
      activeIndex: 1,
      items: [
        {
          uuid: "item-1",
          setlistUuid: "sl-1",
          sortOrder: 1,
          itemType: "song",
          songUuid: "song-deleted",
          songTitle: "Eliminada",
          transposeSemitones: 0,
        },
        {
          uuid: "item-2",
          setlistUuid: "sl-1",
          sortOrder: 2,
          itemType: "song",
          songUuid: "song-live",
          songTitle: "En Vivo",
          transposeSemitones: 0,
        },
      ],
      onNavigateItem: vi.fn(),
    });
    store.projectSlides(
      "song",
      [{ id: "song-live-cover", kind: "cover", title: "En Vivo", text: "En Vivo" }],
      0,
      {
        songUuid: "song-live",
        songTitle: "En Vivo",
        preserveSetlistPlayback: true,
      }
    );
    store.addToQuickQueue({ uuid: "song-deleted", title: "Eliminada" });

    useProjectionStore.getState().clearDeletedSongs(["song-deleted"]);

    const next = useProjectionStore.getState();
    expect(next.source).toBe("song");
    expect(next.songUuid).toBe("song-live");
    expect(next.panicMode).toBe("normal");
    expect(next.quickQueue).toEqual([]);
    expect(next.setlistPlayback?.items).toHaveLength(1);
    expect(next.setlistPlayback?.activeIndex).toBe(0);
  });

  it("preserves an active media channel overlay from Alerts when a song is deleted", () => {
    const store = useProjectionStore.getState();
    store.projectSlides(
      "song",
      [{ id: "song-1-cover", kind: "cover", title: "Canción", text: "Canción" }],
      0,
      { songUuid: "song-1", songTitle: "Canción" }
    );
    store.setMediaOverlay({
      songUuid: "channel:img-1",
      kind: "image",
      url: "blob:channel-image",
      label: "Banner.png",
      playing: false,
      muted: false,
      volume: 1,
      currentTime: 0,
      seekVersion: 1,
      playOnAllVisors: false,
      externalProjectorOpen: true,
    });

    useProjectionStore.getState().clearDeletedSongs(["song-1"]);

    const next = useProjectionStore.getState();
    expect(next.source).toBe("none");
    expect(next.slides).toEqual([]);
    expect(next.mediaOverlay?.songUuid).toBe("channel:img-1");
  });
});
