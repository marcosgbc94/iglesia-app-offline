import { describe, expect, it } from "vitest";
import {
  buildYoutubeEmbedUrl,
  buildYoutubeThumbnailUrl,
  extractYoutubeVideoId,
  formatMediaTime,
} from "@/lib/mediaUrl";

describe("mediaUrl helpers", () => {
  it("extracts YouTube video IDs from watch, short, embed, shorts, live, and music URLs", () => {
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(extractYoutubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=42")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("music.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("returns null for empty, invalid, or non-YouTube URLs", () => {
    expect(extractYoutubeVideoId("")).toBeNull();
    expect(extractYoutubeVideoId("   ")).toBeNull();
    expect(extractYoutubeVideoId("https://vimeo.com/123456789")).toBeNull();
    expect(extractYoutubeVideoId("https://youtube.com/watch?v=abc")).toBeNull();
  });

  it("builds privacy-enhanced YouTube embed URLs with mute and autoplay flags", () => {
    const url = buildYoutubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ", true, false);
    expect(url).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?");
    expect(url).toContain("mute=1");
    expect(url).toContain("autoplay=0");
    expect(url).toContain("enablejsapi=1");
  });

  it("builds 16:9 mqdefault thumbnail URLs for valid YouTube links", () => {
    expect(buildYoutubeThumbnailUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg"
    );
    expect(buildYoutubeThumbnailUrl("https://example.com/video.mp4")).toBeNull();
  });

  it("formats media durations safely including edge cases", () => {
    expect(formatMediaTime(0)).toBe("0:00");
    expect(formatMediaTime(5.9)).toBe("0:05");
    expect(formatMediaTime(65)).toBe("1:05");
    expect(formatMediaTime(3605)).toBe("60:05");
    expect(formatMediaTime(-3)).toBe("0:00");
    expect(formatMediaTime(Number.NaN)).toBe("0:00");
    expect(formatMediaTime(Number.POSITIVE_INFINITY)).toBe("0:00");
  });
});
