import React, { Suspense, lazy, useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { useAppStore } from "@/stores/useAppStore";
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
  getChurchDefaultAccentPalette,
  getChurchDefaultCardGradients,
} from "@/lib/theme";
import { initGlobalScrollFades } from "@/lib/scrollFade";
import { tCurrent, useI18nStore, useT } from "@/i18n";
import type { SetupStatus } from "@/types/models";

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
    <AppErrorBoundary>
      <Suspense fallback={<div className="w-screen h-screen bg-background" />}>
        <OperatorEntry />
        <GlobalConfirmDialog />
        <GlobalLoadingDialog />
        <GlobalNotifications />
      </Suspense>
    </AppErrorBoundary>
  );
};

const OperatorEntry: React.FC = () => {
  const { t } = useT();
  const { activeUser, setSession, setCloudSyncEnabled, setUiTheme } = useAppStore();
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    applyAccentPalette(getChurchDefaultAccentPalette());
    applyCardGradients(getChurchDefaultCardGradients());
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
    void loadBootStatus();
    const timer = window.setTimeout(() => setSplashDone(true), 850);
    return () => window.clearTimeout(timer);
  }, []);

  if (bootError) {
    return (
      <div className="h-screen w-screen flex items-center justify-center p-6 text-sm text-destructive">
        {t("app.bootError", { error: bootError })}
      </div>
    );
  }

  if (!setupStatus || !splashDone) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-5 bg-background bg-shell-gradient select-none">
        <div className="relative flex items-center justify-center">
          <div className="absolute -inset-6 rounded-full bg-primary/20 blur-2xl animate-pulse" />
          <img
            src="/logo.png"
            alt="Himnario Desktop"
            className="relative h-24 w-24 rounded-3xl object-contain drop-shadow-2xl"
          />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-lg font-bold tracking-tight">Himnario</h1>
          <p className="text-xs text-muted-foreground">{t("app.starting")}</p>
        </div>
        <div className="w-40 h-1 rounded-full bg-muted overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-primary animate-pulse" />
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
