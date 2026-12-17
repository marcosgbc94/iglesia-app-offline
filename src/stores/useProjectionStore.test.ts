import { beforeEach, describe, expect, it, vi } from "vitest";
import { useProjectionStore } from "@/stores/useProjectionStore";

vi.mock("@/lib/tauriApi", () => ({
  api: {
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("useProjectionStore", () => {
  beforeEach(() => {
    useProjectionStore.setState({
      source: "none",
      slides: [],
      slideIndex: 0,
      panicMode: "screensaver",
      transposeSemitones: 0,
      autoplayActive: false,
      quickQueue: [],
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
  });

  it("manages temporary quick queue without duplicates", () => {
    useProjectionStore.getState().addToQuickQueue({ uuid: "s1", title: "Canción 1" });
    useProjectionStore.getState().addToQuickQueue({ uuid: "s1", title: "Canción 1" });
    expect(useProjectionStore.getState().quickQueue).toHaveLength(1);

    useProjectionStore.getState().removeFromQuickQueue("s1");
    expect(useProjectionStore.getState().quickQueue).toHaveLength(0);
  });
});
