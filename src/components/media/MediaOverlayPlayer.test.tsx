import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MediaOverlayPlayer } from "@/components/media/MediaOverlayPlayer";
import { useI18nStore } from "@/i18n";
import type { LiveMediaOverlay } from "@/types/models";

vi.mock("@tauri-apps/api/event", () => ({
  emit: vi.fn().mockResolvedValue(undefined),
}));

function makeOverlay(overrides: Partial<LiveMediaOverlay> = {}): LiveMediaOverlay {
  return {
    songUuid: "song-1",
    kind: "video",
    url: "asset://localhost/video/demo.mp4",
    label: "Demo Video",
    playing: true,
    muted: false,
    volume: 1,
    loop: false,
    currentTime: 0,
    seekVersion: 1,
    playOnAllVisors: false,
    externalProjectorOpen: false,
    ...overrides,
  };
}

describe("MediaOverlayPlayer playback & suspension behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useI18nStore.getState().setLocale("es");
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
  });

  it("renders local video and emits progress when active and not suspended", () => {
    const progressEvents: unknown[] = [];
    const listener = (e: Event) => progressEvents.push((e as CustomEvent).detail);
    window.addEventListener("himnario:local-video-progress", listener);

    const { container } = render(
      <MediaOverlayPlayer overlay={makeOverlay()} visorTarget="internal" suspended={false} />
    );

    const video = container.querySelector("video") as HTMLVideoElement;
    expect(video).toBeTruthy();
    expect(video.muted).toBe(false);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();

    Object.defineProperty(video, "currentTime", { value: 12, configurable: true });
    Object.defineProperty(video, "duration", { value: 60, configurable: true });
    fireEvent.loadedMetadata(video);

    expect(progressEvents.length).toBeGreaterThan(0);
    expect(progressEvents[0]).toMatchObject({
      songUuid: "song-1",
      currentTime: 12,
      duration: 60,
      ended: false,
    });

    window.removeEventListener("himnario:local-video-progress", listener);
  });

  it("hides, pauses, mutes, and suppresses progress events when suspended (blackout/clear_text/expanded)", () => {
    const progressEvents: unknown[] = [];
    const listener = (e: Event) => progressEvents.push((e as CustomEvent).detail);
    window.addEventListener("himnario:local-video-progress", listener);

    const { container } = render(
      <MediaOverlayPlayer overlay={makeOverlay()} visorTarget="internal" suspended={true} />
    );

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain("hidden");

    const video = container.querySelector("video") as HTMLVideoElement;
    expect(video).toBeTruthy();
    expect(video.muted).toBe(true);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();

    fireEvent.timeUpdate(video);
    expect(progressEvents).toHaveLength(0);

    window.removeEventListener("himnario:local-video-progress", listener);
  });

  it("renders lightweight external status card on internal visor when external projector is open and playOnAllVisors is false", () => {
    const { container } = render(
      <MediaOverlayPlayer
        overlay={makeOverlay({ externalProjectorOpen: true, playOnAllVisors: false })}
        visorTarget="internal"
      />
    );

    expect(container.querySelector("video")).toBeNull();
    expect(screen.getByText("Demo Video")).toBeInTheDocument();
  });

  it("renders YouTube iframe with privacy-enhanced nocookie embed URL", () => {
    const { container } = render(
      <MediaOverlayPlayer
        overlay={makeOverlay({
          kind: "youtube",
          url: "https://youtu.be/dQw4w9WgXcQ",
          label: "YouTube Track",
        })}
        visorTarget="internal"
      />
    );

    const iframe = container.querySelector("iframe") as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.src).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });
});
