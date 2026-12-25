import React, { useState } from "react";
import { AtSign, Church, KeyRound, Lock, Power, Shield, User as UserIcon } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { confirmAction } from "@/stores/useConfirmStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import type { ChurchConfig, User } from "@/types/models";

interface LoginScreenProps {
  church: ChurchConfig;
  users: User[];
  onLoggedIn: (user: User) => void;
}

function roleLabel(user: User): string {
  if (user.isChurchAccount) return "Cuenta Común";
  if (user.role === "Administrator") return "Administrador";
  if (user.role === "Editor") return "Editor";
  return "Visualizador";
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ church, users, onLoggedIn }) => {
  const churchLogoUrl = useProjectionStore((s) => s.screensaverLogo?.dataUrl ?? null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryUsername, setRecoveryUsername] = useState("admin");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryNewPass, setRecoveryNewPass] = useState("");
  const [recoveryNewPassConfirm, setRecoveryNewPassConfirm] = useState("");
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  const handleLogin = async (user: User, pw?: string) => {
    setError(null);
    setLoading(true);
    try {
      const logged = await api.loginUser(user.uuid, pw);
      onLoggedIn(logged);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectUser = (user: User) => {
    setSelectedUser(user);
    setPassword("");
    setError(null);
    // One-click entry for "Mi Iglesia" when it has no password
    if (user.isChurchAccount && !user.hasPassword) {
      void handleLogin(user);
    }
  };

  const handleRecoverAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRecoverySuccess(null);
    if (isPasswordWeak(recoveryNewPass)) {
      setError("La nueva contraseña es demasiado débil. Combina mayúsculas, números o símbolos.");
      return;
    }
    if (recoveryNewPass !== recoveryNewPassConfirm) {
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }
    try {
      await api.resetAdminPassword(recoveryUsername, recoveryCode, recoveryNewPass);
      setRecoverySuccess("Contraseña de Administrador restablecida. Ya puedes iniciar sesión.");
      setRecoveryMode(false);
      setRecoveryCode("");
      setRecoveryNewPass("");
      setRecoveryNewPassConfirm("");
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center bg-background p-6 overflow-hidden">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-xl space-y-5">
        <div className="flex items-center gap-3">
          <img
            src={churchLogoUrl || "/logo.png"}
            alt={churchLogoUrl ? church.name : "Himnario"}
            className="h-11 w-11 rounded-xl object-contain shrink-0 shadow-md"
          />
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate">{church.name}</h1>
            <p className="text-xs text-muted-foreground">
              Selecciona tu usuario para operar o proyectar
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-md bg-destructive/15 border border-destructive/40 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
        {recoverySuccess && (
          <div className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-500">
            {recoverySuccess}
          </div>
        )}

        {!recoveryMode ? (
          <>
            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
              {users.map((user) => {
                const isSelected = selectedUser?.uuid === user.uuid;
                return (
                  <button
                    key={user.uuid}
                    type="button"
                    onClick={() => handleSelectUser(user)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/15 dark:bg-primary/20"
                        : "border-border bg-background/60 hover:bg-accent/60"
                    }`}
                  >
                    <div className="h-9 w-9 rounded-full bg-secondary text-muted-foreground flex items-center justify-center shrink-0">
                      {user.isChurchAccount ? (
                        <Church className="h-4 w-4" />
                      ) : user.role === "Administrator" ? (
                        <Shield className="h-4 w-4" />
                      ) : (
                        <UserIcon className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{user.displayName}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{roleLabel(user)}</span>
                        {user.hasPassword ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <span>• Sin contraseña</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedUser && (selectedUser.hasPassword || !selectedUser.isChurchAccount) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLogin(selectedUser, password);
                }}
                className="flex items-stretch pt-1"
              >
                <Input
                  leftIcon={<Lock />}
                  type="password"
                  groupClassName="flex-1 h-9 rounded-r-none border-r-0"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={`Contraseña de ${selectedUser.displayName}`}
                  autoFocus
                />
                <Button
                  type="submit"
                  disabled={loading || !password}
                  className="h-9 rounded-l-none shrink-0"
                >
                  {loading ? "Entrando..." : "Iniciar Sesión"}
                </Button>
              </form>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: "¿Salir de Himnario Desktop?",
                    description: "Se cerrará la aplicación por completo.",
                    confirmLabel: "Salir",
                    variant: "destructive",
                  });
                  if (ok) {
                    await api.exitApp();
                  }
                }}
              >
                <Power className="h-3.5 w-3.5" /> Salir
              </Button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode(true);
                  setError(null);
                }}
                className="text-[11px] text-muted-foreground hover:text-primary inline-flex items-center gap-1"
              >
                <KeyRound className="h-3 w-3" />
                ¿Olvidaste la contraseña? Recuperar
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleRecoverAdmin} className="space-y-3">
            <div className="text-xs font-semibold">Recuperación Offline de Administrador</div>
            <Input
              leftIcon={<AtSign />}
              placeholder="Usuario Administrador (ej. admin)"
              value={recoveryUsername}
              onChange={(e) => setRecoveryUsername(e.target.value)}
            />
            <Input
              leftIcon={<KeyRound />}
              placeholder="Código de recuperación (XXXX-XXXX-XXXX-XXXX)"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
            />
            <Input
              leftIcon={<Lock />}
              type="password"
              placeholder="Nueva contraseña"
              value={recoveryNewPass}
              onChange={(e) => setRecoveryNewPass(e.target.value)}
            />
            <PasswordStrengthMeter password={recoveryNewPass} />
            <Input
              leftIcon={<KeyRound />}
              type="password"
              placeholder="Confirmar nueva contraseña"
              value={recoveryNewPassConfirm}
              onChange={(e) => setRecoveryNewPassConfirm(e.target.value)}
            />
            {recoveryNewPassConfirm && recoveryNewPass !== recoveryNewPassConfirm && (
              <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
            )}
            <div className="flex justify-between pt-2">
              <Button type="button" variant="outline" onClick={() => setRecoveryMode(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={
                  !recoveryCode.trim() ||
                  isPasswordWeak(recoveryNewPass) ||
                  recoveryNewPass !== recoveryNewPassConfirm
                }
              >
                Restablecer Contraseña
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
