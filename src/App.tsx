import React, { Suspense, lazy, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api } from "@/lib/tauriApi";
import { useAppStore } from "@/stores/useAppStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { GlobalConfirmDialog } from "@/components/ui/confirm-dialog";
import { GlobalLoadingDialog } from "@/components/ui/loading-dialog";
import { GlobalNotifications } from "@/components/ui/notifications";

const SetupWizard = lazy(() =>
  import("@/features/auth/SetupWizard").then((m) => ({ default: m.SetupWizard }))
);
const OperatorShell = lazy(() =>
  import("@/app/OperatorShell").then((m) => ({ default: m.OperatorShell }))
);
const ProjectorWindow = lazy(() =>
  import("@/features/projector/ProjectorWindow").then((m) => ({ default: m.ProjectorWindow }))
);
const StageWindow = lazy(() =>
  import("@/features/stage/StageWindow").then((m) => ({ default: m.StageWindow }))
);
import {
  applyAccentPalette,
  applyCardGradients,
  applyLowPowerMode,
  getChurchDefaultAccentPalette,
  getChurchDefaultCardGradients,
  getSavedLowPowerMode,
} from "@/lib/theme";
import { initGlobalScrollFades } from "@/lib/scrollFade";
import { tCurrent, useI18nStore, useT } from "@/i18n";
import type { BootProgress, SetupStatus } from "@/types/models";

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen flex flex-col items-center justify-center gap-4 bg-background p-6 text-center">
          <div className="max-w-lg rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive break-words">
            {tCurrent("app.bootError", { error: this.state.error.message || String(this.state.error) })}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            {tCurrent("statsExtra.retry")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const hash = window.location.hash;

  // Dedicated secondary display routes for Tauri multi-window projection
  if (hash.startsWith("#/projector")) {
    return (
      <Suspense fallback={<div className="w-screen h-screen bg-black" />}>
        <ProjectorWindow />
      </Suspense>
    );
  }
  if (hash.startsWith("#/stage")) {
    return (
      <Suspense fallback={<div className="w-screen h-screen bg-black" />}>
        <StageWindow />
      </Suspense>
    );
  }

  return (
    <>
      <AppCloseInterceptor />
      <AppErrorBoundary>
        <Suspense fallback={<div className="w-screen h-screen bg-background" />}>
          <OperatorEntry />
        </Suspense>
      </AppErrorBoundary>
      <GlobalConfirmDialog />
      <GlobalLoadingDialog />
      <GlobalNotifications />
    </>
  );
};

const AppCloseInterceptor: React.FC = () => {
  // Intercept native OS window close button (red X on macOS / top-right X on Windows)
  // Mounted outside AppErrorBoundary so closing the window always works even after a render error.
  useEffect(() => {
    let promptOpen = false;
    const unlistenPromise = listen("app:close-requested", async () => {
      if (promptOpen) return;
      promptOpen = true;
      try {
        const ok = await confirmAction({
          title: tCurrent("header.exitAppConfirmTitle"),
          description: tCurrent("header.exitAppConfirmDesc"),
          confirmLabel: tCurrent("header.exitApp"),
          variant: "destructive",
        });
        if (ok) {
          await api.exitApp();
        }
      } finally {
        promptOpen = false;
      }
    }).catch(() => null);

    return () => {
      void unlistenPromise.then((unlisten) => unlisten?.());
    };
  }, []);

  return null;
};

const OperatorEntry: React.FC = () => {
  const { t } = useT();
  const { activeUser, setSession, setCloudSyncEnabled, setUiTheme } = useAppStore();
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const [bootProgress, setBootProgress] = useState<BootProgress>({
    stage: "opening",
    progress: 10,
    ready: false,
    error: null,
  });

  useEffect(() => {
    applyAccentPalette(getChurchDefaultAccentPalette());
    applyCardGradients(getChurchDefaultCardGradients());
    applyLowPowerMode(getSavedLowPowerMode());
    return initGlobalScrollFades();
  }, []);

  // Apply the church's default UI theme, accent styles, and locale while on Splash / Setup / Login
  useEffect(() => {
    useI18nStore.getState().syncLocaleForUser(activeUser?.uuid ?? null);
    if (activeUser) return;
    applyAccentPalette(getChurchDefaultAccentPalette());
    applyCardGradients(getChurchDefaultCardGradients());
    if (!setupStatus) return;
    const theme = setupStatus.defaultUiTheme ?? "system";
    setUiTheme(theme);
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      if (theme === "dark") {
        root.classList.add("dark");
      } else if (theme === "light") {
        root.classList.remove("dark");
      } else {
        root.classList.toggle("dark", mediaQuery.matches);
      }
    };
    apply();
    if (theme === "system") {
      mediaQuery.addEventListener("change", apply);
      return () => mediaQuery.removeEventListener("change", apply);
    }
  }, [activeUser, setupStatus, setUiTheme]);

  const loadBootStatus = async () => {
    try {
      const status = await api.getSetupStatus();
      setSetupStatus(status);
      setCloudSyncEnabled(status.cloudSyncEnabled);
      const current = await api.getActiveUser();
      setSession(current, status.church);
    } catch (err) {
      setBootError(String(err));
    }
  };

  useEffect(() => {
    let cancelled = false;
    let loadedSetup = false;
    let pollTimer: number | null = null;

    const triggerSetupLoad = () => {
      if (loadedSetup || cancelled) return;
      loadedSetup = true;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      void loadBootStatus();
    };

    const applyProgress = (p: BootProgress) => {
      if (cancelled) return;
      setBootProgress(p);
      if (p.error) {
        setBootError(p.error);
        if (pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        return;
      }
      if (p.ready) {
        triggerSetupLoad();
      }
    };

    const unlistenPromise = listen<BootProgress>("boot:progress", (event) => {
      applyProgress(event.payload);
    }).catch(() => null);

    const checkNow = () => {
      void api
        .getBootProgress()
        .then(applyProgress)
        .catch(() => {
          // Non-Tauri browser preview fallback
          triggerSetupLoad();
        });
    };

    checkNow();
    pollTimer = window.setInterval(checkNow, 250);
    const minSplashTimer = window.setTimeout(() => setSplashDone(true), 600);

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      window.clearTimeout(minSplashTimer);
      void unlistenPromise.then((unlisten) => unlisten?.());
    };
  }, []);

  const bootStageLabel = (() => {
    switch (bootProgress.stage) {
      case "opening":
        return t("app.bootStage_opening");
      case "migrating":
        return t("app.bootStage_migrating");
      case "seeding_catalogs":
        return t("app.bootStage_seeding_catalogs");
      case "indexing_bible":
        return t("app.bootStage_indexing_bible");
      case "finalizing":
        return t("app.bootStage_finalizing");
      case "ready":
        return t("app.bootStage_ready");
      default:
        return t("app.starting");
    }
  })();

  if (bootError) {
    return (
      <div className="h-screen w-screen flex items-center justify-center p-6 text-sm text-destructive">
        {t("app.bootError", { error: bootError })}
      </div>
    );
  }

  if (!setupStatus || !splashDone) {
    const pct = Math.max(8, Math.min(100, bootProgress.progress));
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-5 bg-background bg-shell-gradient select-none">
        <div className="relative flex items-center justify-center">
          <img
            src="/logo.png"
            alt="Himnario Desktop"
            className="relative h-24 w-24 rounded-3xl object-contain drop-shadow-xl"
          />
        </div>
        <div className="text-center space-y-1 max-w-xs px-4">
          <h1 className="text-lg font-bold tracking-tight">Himnario</h1>
          <p className="text-xs text-muted-foreground">{bootStageLabel}</p>
        </div>
        <div className="w-56 space-y-1.5">
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="text-center text-[10px] tabular-nums text-muted-foreground">
            {pct}%
          </div>
        </div>
      </div>
    );
  }

  if (!setupStatus.initialized) {
    return <SetupWizard onCompleted={() => void loadBootStatus()} />;
  }

  if (!activeUser && setupStatus.church) {
    return (
      <LoginScreen
        church={setupStatus.church}
        users={setupStatus.users}
        onLoggedIn={(user) => setSession(user, setupStatus.church)}
      />
    );
  }

  return (
    <OperatorShell
      onLockSession={async () => {
        await Promise.allSettled([
          api.closeProjectorWindow(),
          api.closeStageWindow(),
        ]);
        useProjectionStore.getState().setDisplayStatus(false, false);
        await api.logoutUser();
        useProjectionStore.getState().clearScreen();
        useProjectionStore.getState().clearQuickQueue();
        setSession(null);
        await loadBootStatus();
      }}
    />
  );
};

export default App;
