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
  getSavedAccentPalette,
  getSavedCardGradients,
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

  useEffect(() => {
    applyAccentPalette(getSavedAccentPalette());
    applyCardGradients(getSavedCardGradients());
    return initGlobalScrollFades();
  }, []);

  // Apply the church account's chosen UI theme while on the Login / Setup screens
  useEffect(() => {
    if (activeUser || !setupStatus) return;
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
  }, []);

  if (bootError) {
    return (
      <div className="h-screen w-screen flex items-center justify-center p-6 text-sm text-destructive">
        Error al iniciar Himnario Desktop: {bootError}
      </div>
    );
  }

  if (!setupStatus) {
    return (
      <div className="h-screen w-screen flex items-center justify-center text-xs text-muted-foreground">
        Iniciando Himnario Desktop...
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
