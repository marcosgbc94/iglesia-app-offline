import React, { useState } from "react";
import { AtSign, Church, KeyRound, Languages, Lock, Power, Shield, User as UserIcon } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { formatUserFacingError } from "@/lib/errorFormatter";
import { confirmAction } from "@/stores/useConfirmStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import type { ChurchConfig, User, UserRole } from "@/types/models";

interface LoginScreenProps {
  church: ChurchConfig;
  users: User[];
  onLoggedIn: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ church, users, onLoggedIn }) => {
  const { t, locale, setTemporaryLocale, availableLocales } = useT();
  const churchLogoUrl = useProjectionStore((s) => s.screensaverLogo?.dataUrl ?? null);

  const formatSingleRole = (r: UserRole): string => {
    if (r === "Administrator") return t("auth.roleAdmin");
    if (r === "Editor") return t("auth.roleEditor");
    return t("auth.roleViewer");
  };

  const getRoleLabel = (user: User): string => {
    if (user.isChurchAccount) return t("auth.roleChurchAccount");
    const list = user.roles && user.roles.length > 0 ? user.roles : [user.role];
    return list.map(formatSingleRole).join(" · ");
  };
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryUsername, setRecoveryUsername] = useState("admin");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryNewPass, setRecoveryNewPass] = useState("");
  const [recoveryNewPassConfirm, setRecoveryNewPassConfirm] = useState("");
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  const handleLogin = async (user: User, pw?: string, role?: UserRole | null) => {
    setError(null);
    setLoading(true);
    try {
      const logged = await api.loginUser(user.uuid, pw, role);
      onLoggedIn(logged);
    } catch (err) {
      setError(formatUserFacingError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectUser = (user: User) => {
    const userRoles = user.roles && user.roles.length > 0 ? user.roles : [user.role];
    setSelectedUser(user);
    setSelectedRole(user.isChurchAccount ? null : userRoles[0]);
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
      setError(t("authExtra.weakPasswordError"));
      return;
    }
    if (recoveryNewPass !== recoveryNewPassConfirm) {
      setError(t("auth.passwordsMismatch"));
      return;
    }
    try {
      await api.resetAdminPassword(recoveryUsername, recoveryCode, recoveryNewPass);
      setRecoverySuccess(t("authExtra.adminRecoveredSuccess"));
      setRecoveryMode(false);
      setRecoveryCode("");
      setRecoveryNewPass("");
      setRecoveryNewPassConfirm("");
    } catch (err) {
      setError(formatUserFacingError(err));
    }
  };

  return (
    <div className="relative h-screen w-screen flex items-center justify-center bg-background p-6 overflow-hidden">
      <div className="absolute top-4 left-4 z-10 flex items-center gap-2.5 select-none">
        <div className="h-9 w-9 rounded-xl bg-card/85 border border-border/70 p-1 shadow-sm backdrop-blur-sm flex items-center justify-center overflow-hidden">
          <img
            src="/logo.png"
            alt={t("nav.hymnal")}
            className="h-full w-full object-contain"
          />
        </div>
        <span className="text-sm font-bold uppercase tracking-[0.18em] text-foreground">
          {t("nav.hymnal")}
        </span>
      </div>

      <div className="absolute top-4 right-4 z-10">
        <Select value={locale} onValueChange={setTemporaryLocale}>
          <SelectTrigger
            aria-label={t("settings.languageLabel")}
            className="h-8 w-auto min-w-[120px] gap-1.5 rounded-full bg-card/85 px-3 text-xs shadow-sm backdrop-blur-sm"
          >
            <Languages className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {availableLocales.map((loc) => (
              <SelectItem key={loc.code} value={loc.code} className="text-xs">
                {loc.nativeName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-xl space-y-5">
        <div className="flex items-center gap-3">
          <img
            src={churchLogoUrl || "/logo.png"}
            alt={churchLogoUrl ? church.name : t("authExtra.appLogoAlt")}
            className="h-11 w-11 rounded-xl object-contain shrink-0 shadow-md"
          />
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate">{church.name}</h1>
            <p className="text-xs text-muted-foreground">
              {t("auth.selectUser")}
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
                        <span>{getRoleLabel(user)}</span>
                        {user.hasPassword ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <span>• {t("auth.noPasswordShort")}</span>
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
                  void handleLogin(selectedUser, password, selectedRole);
                }}
                className="space-y-2.5 pt-1"
              >
                {!selectedUser.isChurchAccount &&
                  selectedUser.roles &&
                  selectedUser.roles.length > 1 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {t("settingsUsers.loginProfileLabel")}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {selectedUser.roles.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setSelectedRole(r)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                              selectedRole === r
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-background/70 text-muted-foreground border-border/80 hover:text-foreground hover:bg-accent/60"
                            }`}
                          >
                            {formatSingleRole(r)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                <div className="flex items-stretch">
                  <Input
                    leftIcon={<Lock />}
                    type="password"
                    groupClassName="flex-1 h-9 rounded-r-none border-r-0"
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("auth.passwordForUser", { name: selectedUser.displayName })}
                    autoFocus
                  />
                  <Button
                    type="submit"
                    disabled={loading || !password}
                    className="h-9 rounded-l-none shrink-0"
                  >
                    {loading ? t("auth.signingIn") : t("auth.signIn")}
                  </Button>
                </div>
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
                    title: t("header.exitAppConfirmTitle"),
                    description: t("header.exitAppConfirmDesc"),
                    confirmLabel: t("header.exitApp"),
                    variant: "destructive",
                  });
                  if (ok) {
                    await api.exitApp();
                  }
                }}
              >
                <Power className="h-3.5 w-3.5" /> {t("common.close")}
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
                {t("auth.forgotPassword")}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleRecoverAdmin} className="space-y-3">
            <div className="text-xs font-semibold">{t("auth.recoveryTitle")}</div>
            <Input
              leftIcon={<AtSign />}
              maxLength={40}
              placeholder={t("auth.recoveryUsernamePlaceholder")}
              value={recoveryUsername}
              onChange={(e) => setRecoveryUsername(e.target.value)}
            />
            <Input
              leftIcon={<KeyRound />}
              maxLength={32}
              placeholder={t("auth.recoveryCodePlaceholder")}
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
            />
            <Input
              leftIcon={<Lock />}
              type="password"
              maxLength={128}
              placeholder={t("auth.recoveryNewPassPlaceholder")}
              value={recoveryNewPass}
              onChange={(e) => setRecoveryNewPass(e.target.value)}
            />
            <PasswordStrengthMeter password={recoveryNewPass} />
            <Input
              leftIcon={<KeyRound />}
              type="password"
              maxLength={128}
              placeholder={t("auth.recoveryConfirmPassPlaceholder")}
              value={recoveryNewPassConfirm}
              onChange={(e) => setRecoveryNewPassConfirm(e.target.value)}
            />
            {recoveryNewPassConfirm && recoveryNewPass !== recoveryNewPassConfirm && (
              <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
            )}
            <div className="flex justify-between pt-2">
              <Button type="button" variant="outline" onClick={() => setRecoveryMode(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={
                  !recoveryCode.trim() ||
                  isPasswordWeak(recoveryNewPass) ||
                  recoveryNewPass !== recoveryNewPassConfirm
                }
              >
                {t("auth.resetPasswordButton")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
