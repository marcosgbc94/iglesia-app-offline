import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SongMediaBar } from "@/features/songs/SongMediaBar";
import { useI18nStore } from "@/i18n";
import { useNotificationStore } from "@/stores/useNotificationStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import type { Song } from "@/types/models";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => `asset://localhost/${p}`,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn().mockResolvedValue(() => {}),
  emit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/tauriApi", () => ({
  api: {
    resolveSongMediaPath: vi.fn().mockImplementation((rel: string) => Promise.resolve(rel)),
    fetchYoutubeTitle: vi.fn().mockResolvedValue("Adoracion Oficial Live"),
    getOrCacheYoutubeThumbnail: vi.fn().mockResolvedValue("C:/media/thumbs/dQw4w9WgXcQ.jpg"),
    getDefaultAudioOutput: vi.fn().mockResolvedValue({ name: "USB Audio", kind: "usb" }),
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
  },
}));

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    uuid: "song-test-1",
    code: "001",
    title: "A Cada Instante",
    altTitle: null,
    songTypeUuid: null,
    songTypeName: null,
    musicGenreUuid: null,
    musicGenreName: null,
    languageUuid: null,
    languageName: null,
    toneId: null,
    toneName: null,
    year: null,
    album: null,
    page: null,
    number: null,
    versionLabel: null,
    versionGroupUuid: null,
    videoUrl: null,
    copyright: null,
    ccliSong: null,
    notes: null,
    isMix: false,
    isNote: false,
    isDraft: false,
    visible: true,
    editable: true,
    deletable: true,
    active: true,
    publicDomain: false,
    views: 0,
    version: 1,
    syncStatus: "synced",
    isFavorite: false,
    createdAt: "2026-01-01T00:00:00Z",
    modifiedAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    authors: [],
    tags: [],
    slides: [],
    localMedia: [],
    ...overrides,
  };
}

describe("SongMediaBar user interactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    HTMLMediaElement.prototype.load = vi.fn();
    useI18nStore.getState().setLocale("es");
    useProjectionStore.setState({
      projectorOpen: false,
      playMediaOnAllVisors: false,
      mediaOverlay: null,
      songAudioState: null,
      songVideoState: null,
      songYoutubeState: null,
    });
  });

  it("renders 3 empty upload slots when canEdit is true and invokes callbacks on click", () => {
    const onAttach = vi.fn();
    const onYoutube = vi.fn();

    render(
      <TooltipProvider>
        <SongMediaBar
          song={makeSong()}
          canEdit={true}
          onSongUpdated={vi.fn()}
          onRequestAttachLocalMedia={onAttach}
          onRequestLinkYoutube={onYoutube}
        />
      </TooltipProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Subir audio/i }));
    expect(onAttach).toHaveBeenCalledWith("audio");

    fireEvent.click(screen.getByRole("button", { name: /Subir video local/i }));
    expect(onAttach).toHaveBeenCalledWith("video");

    fireEvent.click(screen.getByRole("button", { name: /Vincular YouTube/i }));
    expect(onYoutube).toHaveBeenCalledTimes(1);
  });

  it("returns null when canEdit is false and the song has no media", () => {
    const { container } = render(
      <TooltipProvider>
        <SongMediaBar song={makeSong()} canEdit={false} onSongUpdated={vi.fn()} />
      </TooltipProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it("displays custom displayName for local media, resolves YouTube title, and manages video/YouTube playback, loop, and volume micro-menu", async () => {
    const onStartLive = vi.fn();
    const song = makeSong({
      videoUrl: "https://youtu.be/dQw4w9WgXcQ",
      localMedia: [
        {
          id: 1,
          songUuid: "song-test-1",
          mediaType: "audio",
          displayName: "Pista Instrumental",
          relativePath: "audio/abc.mp3",
          originalFilename: "325cc03e-raw.mp3",
          sizeBytes: 1024,
          syncToCloud: false,
          updatedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: 2,
          songUuid: "song-test-1",
          mediaType: "video",
          displayName: "Fondo Oficial HD",
          relativePath: "video/xyz.mp4",
          originalFilename: "test-video-raw.mp4",
          sizeBytes: 4096,
          syncToCloud: false,
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
    });

    render(
      <TooltipProvider>
        <SongMediaBar
          song={song}
          canEdit={true}
          onSongUpdated={vi.fn()}
          onMediaStartLive={onStartLive}
        />
      </TooltipProvider>
    );

    // Custom display names shown instead of raw filenames
    expect(screen.getByText("Pista Instrumental")).toBeInTheDocument();
    expect(screen.getByText("Fondo Oficial HD")).toBeInTheDocument();

    // YouTube title resolved asynchronously via oEmbed command
    await waitFor(() => {
      expect(screen.getByText("Adoracion Oficial Live")).toBeInTheDocument();
    });

    // Wait for local video path resolution before starting playback
    await waitFor(() => {
      expect(useProjectionStore.getState().songVideoState?.label).toBe("Fondo Oficial HD");
      expect(useProjectionStore.getState().songYoutubeState?.label).toBe("Adoracion Oficial Live");
    });

    // Click Play on local video -> triggers onMediaStartLive and activates video overlay
    const playVideoBtn = screen.getByRole("button", { name: /Reproducir video en visor/i });
    fireEvent.click(playVideoBtn);

    expect(onStartLive).toHaveBeenCalledTimes(1);
    expect(useProjectionStore.getState().mediaOverlay).toMatchObject({
      songUuid: "song-test-1",
      kind: "video",
      label: "Fondo Oficial HD",
      playing: true,
      loop: false,
    });

    // Toggle loop on local video -> updates live mediaOverlay.loop
    const loopButtons = screen.getAllByTitle(/Repetir en bucle/i);
    expect(loopButtons).toHaveLength(2); // Audio + Local Video only
    fireEvent.click(loopButtons[1]);
    expect(useProjectionStore.getState().mediaOverlay?.loop).toBe(true);

    // Open volume micro-menu popover for audio
    const audioVolBtn = screen.getByRole("button", { name: /Volumen de audio/i });
    fireEvent.click(audioVolBtn);
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Stop local video -> clears mediaOverlay
    const stopVideoBtn = screen.getByTitle(/Detener video y volver a diapositivas/i);
    fireEvent.click(stopVideoBtn);
    expect(useProjectionStore.getState().mediaOverlay).toBeNull();
  });

  it("blocks opening YouTube when offline, shows a warning toast, and still displays cached cover", async () => {
    const onStartLive = vi.fn();
    useNotificationStore.setState({ toasts: [] });
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });

    render(
      <TooltipProvider>
        <SongMediaBar
          song={makeSong({ videoUrl: "https://youtu.be/dQw4w9WgXcQ" })}
          canEdit={true}
          onSongUpdated={vi.fn()}
          onMediaStartLive={onStartLive}
        />
      </TooltipProvider>
    );

    // Cached YouTube cover is still rendered offline
    await waitFor(() => {
      const img = document.querySelector("img");
      expect(img).not.toBeNull();
      expect(img?.getAttribute("src")).toContain("dQw4w9WgXcQ.jpg");
    });

    // Clicking Play while offline does nothing except show warning toast
    const playYtBtn = screen.getByRole("button", { name: /Reproducir YouTube en visor/i });
    fireEvent.click(playYtBtn);

    expect(onStartLive).not.toHaveBeenCalled();
    expect(useProjectionStore.getState().mediaOverlay).toBeNull();
    const toasts = useNotificationStore.getState().toasts;
    expect(toasts.length).toBe(1);
    expect(toasts[0].variant).toBe("warning");
    expect(toasts[0].title).toMatch(/Sin conexión a internet/i);

    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });
});
