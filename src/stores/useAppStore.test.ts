import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores/useAppStore";

describe("useAppStore navigation history", () => {
  beforeEach(() => {
    useAppStore.getState().setNavigationGuard(null);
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

  it("intercepts tab navigation and history actions when navigationGuard is active", () => {
    useAppStore.getState().setActiveTab("bible");
    useAppStore.getState().setActiveTab("hymnal");

    let pendingProceed: (() => void) | null = null;
    useAppStore.getState().setNavigationGuard((proceed) => {
      pendingProceed = proceed;
    });

    // Attempting to switch tab should be intercepted
    useAppStore.getState().setActiveTab("alerts");
    expect(useAppStore.getState().activeTab).toBe("hymnal");
    expect(pendingProceed).not.toBeNull();

    // Confirming via proceed() clears the guard and completes navigation
    pendingProceed!();
    expect(useAppStore.getState().activeTab).toBe("alerts");
    expect(useAppStore.getState().navigationGuard).toBeNull();

    // Also intercepts goBack when guard is set again
    pendingProceed = null;
    useAppStore.getState().setNavigationGuard((proceed) => {
      pendingProceed = proceed;
    });
    useAppStore.getState().goBack();
    expect(useAppStore.getState().activeTab).toBe("alerts");
    pendingProceed!();
    expect(useAppStore.getState().activeTab).toBe("hymnal");
  });
});
