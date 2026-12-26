import { useEffect, useState } from "react";
import {
  applyCardGradients,
  applyLowPowerMode,
  getSavedLowPowerMode,
  saveLiveBarGlass,
  saveNavSolidBackground,
  saveVisorAmbientGlow,
} from "@/lib/theme";
import { useProjectionStore } from "@/stores/useProjectionStore";

export interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number;
  addEventListener(type: "chargingchange" | "levelchange", listener: EventListener): void;
  removeEventListener(type: "chargingchange" | "levelchange", listener: EventListener): void;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

export interface BatteryStatus {
  supported: boolean;
  onBattery: boolean;
  level: number | null;
}

const DEFAULT_BATTERY_STATUS: BatteryStatus = {
  supported: false,
  onBattery: false,
  level: null,
};

/**
 * Reactive hook for the saved Low-Power Mode setting across both the main
 * Operator window (custom event) and external Projector/Stage windows (storage event).
 */
export function useLowPowerMode(): boolean {
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(() => getSavedLowPowerMode());

  useEffect(() => {
    const syncFromStorage = () => {
      const enabled = getSavedLowPowerMode();
      setLowPowerMode(enabled);
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("low-power", enabled);
      }
    };
    const onCustom = (e: Event) => {
      const enabled = Boolean((e as CustomEvent<boolean>).detail);
      setLowPowerMode(enabled);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "himnario.lowPowerMode") {
        syncFromStorage();
      }
    };
    window.addEventListener("himnario:low-power-changed", onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("himnario:low-power-changed", onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return lowPowerMode;
}

/**
 * Detects whether the device is currently running unplugged on battery power
 * via the Chromium/WebView2 Battery Status API. Desktops without a battery
 * report `charging: true`, so `onBattery` stays `false`.
 */
export function useBatteryStatus(): BatteryStatus {
  const [status, setStatus] = useState<BatteryStatus>(DEFAULT_BATTERY_STATUS);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const nav = navigator as NavigatorWithBattery;
    if (typeof nav.getBattery !== "function") return;

    let disposed = false;
    let manager: BatteryManagerLike | null = null;

    const readBattery = (bat: BatteryManagerLike) => {
      if (disposed) return;
      const pct =
        typeof bat.level === "number" && Number.isFinite(bat.level)
          ? Math.max(0, Math.min(100, Math.round(bat.level * 100)))
          : null;
      setStatus({
        supported: true,
        onBattery: !bat.charging,
        level: pct,
      });
    };

    const onChange = () => {
      if (manager) readBattery(manager);
    };

    void nav
      .getBattery()
      .then((bat) => {
        if (disposed || !bat) return;
        manager = bat;
        readBattery(bat);
        bat.addEventListener("chargingchange", onChange);
        bat.addEventListener("levelchange", onChange);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (manager) {
        manager.removeEventListener("chargingchange", onChange);
        manager.removeEventListener("levelchange", onChange);
      }
    };
  }, []);

  return status;
}

/**
 * Applies the full Low-Power Mode preset (same bundle as Settings -> Appearance),
 * disabling heavy blur/glass/gradients/ambient glow/transitions and dual-video crossfade.
 */
export function activateLowPowerProfile(userUuid?: string | null): void {
  applyLowPowerMode(true);
  saveLiveBarGlass(false);
  saveNavSolidBackground(true);
  applyCardGradients(false, userUuid ?? undefined);
  saveVisorAmbientGlow(false);
  useProjectionStore.getState().setSlideTransition("none");
}
