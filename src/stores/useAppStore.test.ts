import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores/useAppStore";

describe("useAppStore navigation history", () => {
  beforeEach(() => {
    useAppStore.getState().resetNavHistory("hymnal");
  });

  it("records visited pages, supports back/forward, and truncates forward stack on new branch", () => {
    const store = useAppStore.getState();
    store.setActiveTab("bible");
    store.setActiveTab("stats");
    store.setActiveTab("stats"); // duplicate consecutive ignored

    expect(useAppStore.getState().navHistory).toEqual(["hymnal", "bible", "stats"]);
    expect(useAppStore.getState().navHistoryIndex).toBe(2);

    useAppStore.getState().goBack();
    expect(useAppStore.getState().activeTab).toBe("bible");
    expect(useAppStore.getState().navHistoryIndex).toBe(1);

    useAppStore.getState().goBack();
    expect(useAppStore.getState().activeTab).toBe("hymnal");
    expect(useAppStore.getState().navHistoryIndex).toBe(0);

    // Going back at index 0 is a no-op
    useAppStore.getState().goBack();
    expect(useAppStore.getState().activeTab).toBe("hymnal");

    useAppStore.getState().goForward();
    expect(useAppStore.getState().activeTab).toBe("bible");

    // Navigating to a new page truncates forward history ("stats")
    useAppStore.getState().setActiveTab("settings");
    expect(useAppStore.getState().navHistory).toEqual(["hymnal", "bible", "settings"]);
    expect(useAppStore.getState().navHistoryIndex).toBe(2);
  });
});
