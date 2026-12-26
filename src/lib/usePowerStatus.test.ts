import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  activateLowPowerProfile,
  useBatteryStatus,
  useLowPowerMode,
  type BatteryManagerLike,
} from "@/lib/usePowerStatus";
import {
  applyLowPowerMode,
  getSavedLiveBarGlass,
  getSavedLowPowerMode,
  getSavedNavSolidBackground,
  getSavedVisorAmbientGlow,
} from "@/lib/theme";
import { useProjectionStore } from "@/stores/useProjectionStore";

vi.mock("@/lib/tauriApi", () => ({
  api: {
    broadcastProjectionState: vi.fn().mockResolvedValue(undefined),
    broadcastScrollSync: vi.fn().mockResolvedValue(undefined),
  },
}));

class MockBatteryManager extends EventTarget implements BatteryManagerLike {
  charging: boolean;
  level: number;
  constructor(charging: boolean, level: number) {
    super();
    this.charging = charging;
    this.level = level;
  }
}

describe("usePowerStatus", () => {
  const originalGetBattery = (navigator as Navigator & { getBattery?: unknown }).getBattery;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("low-power");
  });

  afterEach(() => {
    if (originalGetBattery === undefined) {
      delete (navigator as Navigator & { getBattery?: unknown }).getBattery;
    } else {
      Object.defineProperty(navigator, "getBattery", {
        configurable: true,
        value: originalGetBattery,
      });
    }
  });

  it("detects when running on battery and updates when charger state changes", async () => {
    const mockBat = new MockBatteryManager(false, 0.64);
    Object.defineProperty(navigator, "getBattery", {
      configurable: true,
      value: vi.fn().mockResolvedValue(mockBat),
    });

    const { result } = renderHook(() => useBatteryStatus());

    await waitFor(() => {
      expect(result.current.supported).toBe(true);
    });
    expect(result.current.onBattery).toBe(true);
    expect(result.current.level).toBe(64);

    act(() => {
      mockBat.charging = true;
      mockBat.level = 0.65;
      mockBat.dispatchEvent(new Event("chargingchange"));
    });

    expect(result.current.onBattery).toBe(false);
    expect(result.current.level).toBe(65);
  });

  it("reports onBattery=false on plugged-in or desktop machines", async () => {
    const mockBat = new MockBatteryManager(true, 1);
    Object.defineProperty(navigator, "getBattery", {
      configurable: true,
      value: vi.fn().mockResolvedValue(mockBat),
    });

    const { result } = renderHook(() => useBatteryStatus());

    await waitFor(() => {
      expect(result.current.supported).toBe(true);
    });
    expect(result.current.onBattery).toBe(false);
    expect(result.current.level).toBe(100);
  });

  it("reacts to low-power mode changes and applies the full low-power profile", () => {
    const { result } = renderHook(() => useLowPowerMode());
    expect(result.current).toBe(false);

    act(() => {
      activateLowPowerProfile("user-1");
    });

    expect(result.current).toBe(true);
    expect(getSavedLowPowerMode()).toBe(true);
    expect(getSavedLiveBarGlass()).toBe(false);
    expect(getSavedNavSolidBackground()).toBe(true);
    expect(getSavedVisorAmbientGlow()).toBe(false);
    expect(useProjectionStore.getState().slideTransition).toBe("none");
    expect(document.documentElement.classList.contains("low-power")).toBe(true);

    act(() => {
      applyLowPowerMode(false);
    });
    expect(result.current).toBe(false);
  });
});
