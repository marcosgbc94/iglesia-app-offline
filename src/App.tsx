import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { SetupWizard } from "@/features/auth/SetupWizard";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { OperatorShell } from "@/app/OperatorShell";
import { ProjectorWindow } from "@/features/projector/ProjectorWindow";
import { StageWindow } from "@/features/stage/StageWindow";
import { GlobalConfirmDialog } from "@/components/ui/confirm-dialog";
import { GlobalNotifications } from "@/components/ui/notifications";
import {
  applyAccentPalette,
  applyCardGradients,
  getChurchDefaultAccentPalette,
  getChurchDefaultCardGradients,
} from "@/lib/theme";
import { initGlobalScrollFades } from "@/lib/scrollFade";
import type { SetupStatus } from "@/types/models";

export const App: React.FC = () => {
  const hash = window.location.hash;

  // Dedicated secondary display routes for Tauri multi-window projection
  if (hash.startsWith("#/projector")) {
    return <ProjectorWindow />;
  }
  if (hash.startsWith("#/stage")) {
    return <StageWindow />;
  }

  return (
    <>
      <OperatorEntry />
      <GlobalConfirmDialog />
      <GlobalNotifications />
    </>
  );
};

const OperatorEntry: React.FC = () => {
  const { activeUser, setSession, setCloudSyncEnabled, setUiTheme } = useAppStore();
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    applyAccentPalette(getChurchDefaultAccentPalette());
    applyCardGradients(getChurchDefaultCardGradients());
    return initGlobalScrollFades();
  }, []);

  // Apply the church's default UI theme & accent styles while on Splash / Setup / Login screens
  useEffect(() => {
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
        Error al iniciar Himnario Desktop: {bootError}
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
          <p className="text-xs text-muted-foreground">Iniciando aplicación...</p>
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
