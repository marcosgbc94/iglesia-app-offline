import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  AtSign,
  Check,
  Church,
  Copy,
  Hash,
  Image as ImageIcon,
  Info,
  KeyRound,
  Languages,
  Lock,
  MapPin,
  ShieldCheck,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { setChurchDefaultLocale, useT } from "@/i18n";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Stepper, type StepperStep } from "@/components/ui/stepper";
import { Input } from "@/components/ui/primitives";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import type { SetupInitialResult } from "@/types/models";

interface SetupWizardProps {
  onCompleted: (result: SetupInitialResult) => void;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({ onCompleted }) => {
  const { t, locale, setLocale, availableLocales } = useT();
  const setupSteps: StepperStep[] = [
    { id: 1, title: t("setup.stepChurchTitle"), description: t("setup.stepChurchDesc") },
    { id: 2, title: t("setup.stepUsersTitle"), description: t("setup.stepUsersDesc") },
    { id: 3, title: t("setup.stepFinishTitle"), description: t("setup.stepFinishDesc") },
  ];

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [churchName, setChurchName] = useState("");
  const [address, setAddress] = useState("");
  const [pastor, setPastor] = useState("");
  const [ccliNumber, setCcliNumber] = useState("");
  const [churchLogoDataUrl, setChurchLogoDataUrl] = useState<string | null>(null);

  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminDisplayName, setAdminDisplayName] = useState(() => t("auth.roleAdmin"));
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SetupInitialResult | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const handleFinish = async () => {
    setError(null);
    if (!churchName.trim()) {
      setError(t("setup.churchNameRequired"));
      setStep(1);
      return;
    }
    if (!adminUsername.trim()) {
      setError(t("setup.adminUsernameRequired"));
      return;
    }
    if (isPasswordWeak(adminPassword)) {
      setError(t("setup.adminPasswordWeak"));
      return;
    }
    if (adminPassword !== adminPasswordConfirm) {
      setError(t("setup.adminPasswordsMismatch"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.runInitialSetup({
        churchName: churchName.trim(),
        address: address.trim() || undefined,
        pastor: pastor.trim() || undefined,
        ccliNumber: ccliNumber.trim() || undefined,
        adminUsername: adminUsername.trim(),
        adminDisplayName: adminDisplayName.trim() || t("auth.roleAdmin"),
        adminPassword,
        additionalUsers: [],
      });
      if (churchLogoDataUrl) {
        useProjectionStore.getState().setScreensaverLogo({
          dataUrl: churchLogoDataUrl,
          position: "center",
        });
      }
      setResult(res);
      setStep(3);
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative h-screen w-screen flex items-center justify-center bg-background p-6 overflow-hidden">
      <div className="absolute top-4 right-4 z-10">
        <Select
          value={locale}
          onValueChange={(val) => {
            const prevDefaultAdmin = t("auth.roleAdmin");
            setChurchDefaultLocale(val);
            setLocale(val, null);
            if (!adminDisplayName.trim() || adminDisplayName === prevDefaultAdmin) {
              setAdminDisplayName(val === "en" ? "Administrator" : "Administrador");
            }
          }}
        >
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
      <div className="w-full max-w-2xl max-h-[calc(100vh-3rem)] rounded-xl border bg-card shadow-lg flex flex-col overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b shrink-0 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/logo.png"
                alt="Himnario"
                className="h-11 w-11 rounded-xl object-contain shrink-0 shadow-md"
              />
              <div className="min-w-0">
                <h1 className="text-lg font-bold leading-tight">{t("auth.welcomeTitle")}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("setup.welcomeSubtitle")}
                </p>
              </div>
            </div>
            <RoundIconButton
              size="sm"
              tone="destructive"
              onClick={() => setExitConfirmOpen(true)}
              title={t("setup.cancelAndExitAria")}
              aria-label={t("setup.cancelAndExitAria")}
            >
              <X className="h-4 w-4" />
            </RoundIconButton>
          </div>
          <Stepper
            steps={setupSteps}
            currentStep={step}
            onStepClick={(targetStep) => {
              if (step < 3 && targetStep < step) {
                setError(null);
                setStep(targetStep as 1 | 2);
              }
            }}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
        {error && (
          <div className="rounded-md bg-destructive/15 border border-destructive/40 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">{t("setup.churchNameLabel")}</label>
              <Input
                leftIcon={<Church />}
                value={churchName}
                onChange={(e) => setChurchName(e.target.value)}
                placeholder={t("setup.churchNamePlaceholder")}
                maxLength={100}
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">{t("setup.pastorLabel")}</label>
                <Input leftIcon={<Users />} value={pastor} onChange={(e) => setPastor(e.target.value)} placeholder={t("setup.pastorPlaceholder")} maxLength={100} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">{t("setup.ccliLabel")}</label>
                <Input leftIcon={<Hash />} value={ccliNumber} onChange={(e) => setCcliNumber(e.target.value)} placeholder={t("setup.ccliPlaceholder")} maxLength={32} />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">{t("setup.addressLabel")}</label>
              <Input leftIcon={<MapPin />} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("setup.addressPlaceholder")} maxLength={200} />
            </div>

            {/* Optional Church Logo upload (used in Screensaver & Mi Iglesia) */}
            <div className="rounded-xl border border-border/80 bg-muted/25 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-xl border border-border/70 bg-background/80 flex items-center justify-center overflow-hidden shrink-0">
                  {churchLogoDataUrl ? (
                    <img
                      src={churchLogoDataUrl}
                      alt={t("setup.churchLogoAlt")}
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-muted-foreground/60" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{t("setup.churchLogoTitle")}</div>
                  <p className="text-[11px] text-muted-foreground">
                    {t("setup.churchLogoDesc")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        setError(t("setup.logoTooLarge"));
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result !== "string") return;
                        const dataUrl = reader.result;
                        const img = new Image();
                        img.onload = () => {
                          if (img.naturalWidth > 300 || img.naturalHeight > 300) {
                            setError(
                              t("setup.logoDimensionsExceeded", {
                                width: img.naturalWidth,
                                height: img.naturalHeight,
                              })
                            );
                            return;
                          }
                          setChurchLogoDataUrl(dataUrl);
                          setError(null);
                        };
                        img.onerror = () => setError(t("setup.logoReadError"));
                        img.src = dataUrl;
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/50 text-primary hover:bg-primary/10 text-xs font-medium cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    {churchLogoDataUrl ? t("setup.changeLogo") : t("setup.uploadLogo")}
                  </span>
                </label>
                {churchLogoDataUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs text-destructive hover:text-destructive"
                    onClick={() => setChurchLogoDataUrl(null)}
                  >
                    {t("setup.removeLogo")}
                  </Button>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => {
                  if (!churchName.trim()) {
                    setError(t("setup.enterChurchName"));
                    return;
                  }
                  setError(null);
                  setStep(2);
                }}
              >
                {t("setup.continueToUsers")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {t("setup.primaryAdminTitle")}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("setup.usernameLabel")}</label>
                  <Input
                    leftIcon={<AtSign />}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={40}
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("setup.displayNameLabel")}</label>
                  <Input leftIcon={<User />} maxLength={80} value={adminDisplayName} onChange={(e) => setAdminDisplayName(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("setup.passwordLabel")}</label>
                  <Input
                    leftIcon={<Lock />}
                    type="password"
                    maxLength={128}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("setup.confirmPasswordLabel")}</label>
                  <Input
                    leftIcon={<KeyRound />}
                    type="password"
                    maxLength={128}
                    value={adminPasswordConfirm}
                    onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                  />
                </div>
              </div>
              <PasswordStrengthMeter password={adminPassword} />
              {adminPasswordConfirm && adminPassword !== adminPasswordConfirm && (
                <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
              )}
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/40 p-3.5 flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  {t("setup.infoMoreUsersPrefix")}
                  <strong className="text-foreground">{t("setup.infoMoreUsersPath")}</strong>
                  {t("setup.infoMoreUsersSuffix")}
                </p>
                <p>
                  {t("setup.infoChurchAccountPart1")}
                  <strong className="text-foreground">{t("setup.infoChurchAccountName")}</strong>
                  {t("setup.infoChurchAccountPart2")}
                  <strong className="text-foreground">{t("nav.settings")}</strong>
                  {t("setup.infoChurchAccountPart3")}
                </p>
              </div>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                {t("common.back")}
              </Button>
              <Button
                onClick={handleFinish}
                disabled={
                  submitting ||
                  !adminUsername.trim() ||
                  isPasswordWeak(adminPassword) ||
                  adminPassword !== adminPasswordConfirm
                }
              >
                {submitting ? t("setup.initializing") : t("setup.finishSetup")}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        )}

        {step === 3 && result && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-500">
                <KeyRound className="h-4 w-4" />
                {t("setup.saveRecoveryTitle")}
              </div>
              <p className="text-xs text-muted-foreground">
                {t("setup.saveRecoveryDesc")}
              </p>
              <div className="relative flex items-center justify-center py-3 px-12 rounded bg-background border">
                <span className="font-mono text-xl font-bold tracking-widest select-all">
                  {result.recoveryCode}
                </span>
                <RoundIconButton
                  size="sm"
                  tone={copiedRecovery ? "primary" : "default"}
                  active={copiedRecovery}
                  className="absolute right-2.5"
                  title={copiedRecovery ? t("setup.codeCopied") : t("setup.copyCode")}
                  aria-label={copiedRecovery ? t("setup.codeCopied") : t("setup.copyCode")}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(result.recoveryCode);
                      setCopiedRecovery(true);
                      window.setTimeout(() => setCopiedRecovery(false), 2000);
                    } catch {
                      // ignore clipboard errors
                    }
                  }}
                >
                  {copiedRecovery ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </RoundIconButton>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => onCompleted(result)}>{t("setup.goToLogin")}</Button>
            </div>
          </div>
        )}
        </div>
      </div>

      <Dialog open={exitConfirmOpen} onOpenChange={setExitConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {step < 3 ? t("setup.cancelConfirmTitle") : t("setup.exitConfirmTitle")}
            </DialogTitle>
            <DialogDescription>
              {step < 3
                ? t("setup.cancelConfirmDesc")
                : t("setup.exitConfirmDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setExitConfirmOpen(false)}>
              {t("setup.stayHere")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void api.exitApp()}
            >
              {step < 3 ? t("setup.cancelAndExitButton") : t("setup.exitAppButton")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
