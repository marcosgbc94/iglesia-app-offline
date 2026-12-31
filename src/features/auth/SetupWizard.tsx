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
  Plus,
  ShieldCheck,
  Trash2,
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
import { Switch } from "@/components/ui/switch";
import { formatPersonDisplay } from "@/features/settings/PeopleSectionPanel";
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
import type { PersonReference, SetupInitialResult, UserRole } from "@/types/models";

interface DraftAdditionalUser {
  id: string;
  username: string;
  displayName: string;
  usePersonName: boolean;
  password: string;
  role: UserRole;
  reference: PersonReference;
  firstName: string;
  lastName: string;
  motherLastName: string;
}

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
  const [adminReference, setAdminReference] = useState<PersonReference>("hno");
  const [adminFirstName, setAdminFirstName] = useState("");
  const [adminLastName, setAdminLastName] = useState("");
  const [adminMotherLastName, setAdminMotherLastName] = useState("");
  const [adminDisplayName, setAdminDisplayName] = useState(() => t("auth.roleAdmin"));
  const [adminUsePersonName, setAdminUsePersonName] = useState(true);
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");
  const [additionalUsers, setAdditionalUsers] = useState<DraftAdditionalUser[]>([]);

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
    if (!adminFirstName.trim() || !adminLastName.trim()) {
      setError(t("setup.adminPersonRequired"));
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
    for (const extra of additionalUsers) {
      if (
        !extra.username.trim() ||
        isPasswordWeak(extra.password) ||
        !extra.firstName.trim() ||
        !extra.lastName.trim()
      ) {
        setError(t("setup.extraUserIncomplete"));
        return;
      }
    }
    setSubmitting(true);
    try {
      const adminPersonFullName = formatPersonDisplay({
        firstName: adminFirstName,
        lastName: adminLastName,
        motherLastName: adminMotherLastName || null,
      });
      const computedAdminDisplay = adminUsePersonName
        ? adminPersonFullName || t("auth.roleAdmin")
        : adminDisplayName.trim() || adminPersonFullName || t("auth.roleAdmin");
      const res = await api.runInitialSetup({
        churchName: churchName.trim(),
        address: address.trim() || undefined,
        pastor: pastor.trim() || undefined,
        ccliNumber: ccliNumber.trim() || undefined,
        adminUsername: adminUsername.trim(),
        adminDisplayName: computedAdminDisplay,
        adminPassword,
        adminPerson: {
          firstName: adminFirstName.trim(),
          lastName: adminLastName.trim(),
          motherLastName: adminMotherLastName.trim() || null,
          reference: adminReference,
        },
        additionalUsers: additionalUsers.map((extra) => {
          const extraFullName = formatPersonDisplay({
            firstName: extra.firstName,
            lastName: extra.lastName,
            motherLastName: extra.motherLastName || null,
          });
          return {
            username: extra.username.trim(),
            displayName: extra.usePersonName
              ? extraFullName
              : extra.displayName.trim() || extraFullName,
            password: extra.password,
            role: extra.role,
            linkToAdminPerson: false,
            person: {
              firstName: extra.firstName.trim(),
              lastName: extra.lastName.trim(),
              motherLastName: extra.motherLastName.trim() || null,
              reference: extra.reference,
            },
          };
        }),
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
          <div className="space-y-4 max-h-[64vh] overflow-y-auto pr-1">
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {t("setup.primaryAdminTitle")}
              </div>
              {/* Person details (minimal data) */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("people.refLabel")}</label>
                  <Select
                    value={adminReference}
                    onValueChange={(v) => setAdminReference(v as PersonReference)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hno">{t("people.refHnoFull")}</SelectItem>
                      <SelectItem value="hna">{t("people.refHnaFull")}</SelectItem>
                      <SelectItem value="visita">{t("people.refVisitaFull")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("people.firstNameLabel")}</label>
                  <Input
                    maxLength={80}
                    value={adminFirstName}
                    placeholder={t("people.firstNamePlaceholder")}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAdminFirstName(v);
                      if (adminUsePersonName) {
                        const auto = formatPersonDisplay({
                          firstName: v,
                          lastName: adminLastName,
                          motherLastName: adminMotherLastName || null,
                        });
                        setAdminDisplayName(auto || t("auth.roleAdmin"));
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("people.lastNameLabel")}</label>
                  <Input
                    maxLength={80}
                    value={adminLastName}
                    placeholder={t("people.lastNamePlaceholder")}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAdminLastName(v);
                      if (adminUsePersonName) {
                        const auto = formatPersonDisplay({
                          firstName: adminFirstName,
                          lastName: v,
                          motherLastName: adminMotherLastName || null,
                        });
                        setAdminDisplayName(auto || t("auth.roleAdmin"));
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">{t("people.motherLastNameLabel")}</label>
                  <Input
                    maxLength={80}
                    value={adminMotherLastName}
                    placeholder={t("people.motherLastNamePlaceholder")}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAdminMotherLastName(v);
                      if (adminUsePersonName) {
                        const auto = formatPersonDisplay({
                          firstName: adminFirstName,
                          lastName: adminLastName,
                          motherLastName: v || null,
                        });
                        setAdminDisplayName(auto || t("auth.roleAdmin"));
                      }
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/25 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium">{t("people.usePersonNameToggle")}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {t("people.usePersonNameToggleDesc")}
                  </div>
                </div>
                <Switch
                  checked={adminUsePersonName}
                  onCheckedChange={(checked) => {
                    setAdminUsePersonName(checked);
                    if (checked) {
                      const auto = formatPersonDisplay({
                        firstName: adminFirstName,
                        lastName: adminLastName,
                        motherLastName: adminMotherLastName || null,
                      });
                      setAdminDisplayName(auto || t("auth.roleAdmin"));
                    }
                  }}
                />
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
                  <Input
                    leftIcon={<User />}
                    maxLength={80}
                    value={adminDisplayName}
                    disabled={adminUsePersonName}
                    onChange={(e) => {
                      setAdminUsePersonName(false);
                      setAdminDisplayName(e.target.value);
                    }}
                  />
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

            {/* Optional Additional Users */}
            <div className="rounded-lg border p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Users className="h-4 w-4 text-primary" />
                  <span>{t("setup.additionalUsersTitle")}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() =>
                    setAdditionalUsers((prev) => [
                      ...prev,
                      {
                        id: `${Date.now()}-${prev.length}`,
                        username: "",
                        displayName: "",
                        usePersonName: true,
                        password: "",
                        role: "Editor",
                        reference: "hno",
                        firstName: "",
                        lastName: "",
                        motherLastName: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("setup.addAdditionalUserBtn")}
                </Button>
              </div>

              {additionalUsers.map((extra, idx) => (
                <div
                  key={extra.id}
                  className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Select
                        value={extra.role}
                        onValueChange={(val) =>
                          setAdditionalUsers((prev) =>
                            prev.map((u, i) =>
                              i === idx ? { ...u, role: val as UserRole } : u
                            )
                          )
                        }
                      >
                        <SelectTrigger className="h-7 w-40 text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Administrator">{t("auth.roleAdmin")}</SelectItem>
                          <SelectItem value="Editor">{t("auth.roleEditor")}</SelectItem>
                          <SelectItem value="Viewer">{t("auth.roleViewer")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      aria-label={t("setup.removeAdditionalUserAria")}
                      onClick={() =>
                        setAdditionalUsers((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <Select
                      value={extra.reference}
                      onValueChange={(val) =>
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) =>
                            i === idx ? { ...u, reference: val as PersonReference } : u
                          )
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hno">{t("people.refHnoFull")}</SelectItem>
                        <SelectItem value="hna">{t("people.refHnaFull")}</SelectItem>
                        <SelectItem value="visita">{t("people.refVisitaFull")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      maxLength={80}
                      value={extra.firstName}
                      placeholder={t("people.firstNameLabel")}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) => {
                            if (i !== idx) return u;
                            const auto = formatPersonDisplay({
                              firstName: v,
                              lastName: u.lastName,
                              motherLastName: u.motherLastName || null,
                            });
                            return {
                              ...u,
                              firstName: v,
                              displayName: u.usePersonName ? auto : u.displayName,
                            };
                          })
                        );
                      }}
                    />
                    <Input
                      maxLength={80}
                      value={extra.lastName}
                      placeholder={t("people.lastNameLabel")}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) => {
                            if (i !== idx) return u;
                            const auto = formatPersonDisplay({
                              firstName: u.firstName,
                              lastName: v,
                              motherLastName: u.motherLastName || null,
                            });
                            return {
                              ...u,
                              lastName: v,
                              displayName: u.usePersonName ? auto : u.displayName,
                            };
                          })
                        );
                      }}
                    />
                    <Input
                      maxLength={80}
                      value={extra.motherLastName}
                      placeholder={t("people.motherLastNamePlaceholder")}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) => {
                            if (i !== idx) return u;
                            const auto = formatPersonDisplay({
                              firstName: u.firstName,
                              lastName: u.lastName,
                              motherLastName: v || null,
                            });
                            return {
                              ...u,
                              motherLastName: v,
                              displayName: u.usePersonName ? auto : u.displayName,
                            };
                          })
                        );
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-2.5 py-1.5">
                    <span className="text-[11px] text-muted-foreground">
                      {t("people.usePersonNameToggle")}
                    </span>
                    <Switch
                      checked={extra.usePersonName}
                      onCheckedChange={(checked) =>
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) => {
                            if (i !== idx) return u;
                            const auto = formatPersonDisplay({
                              firstName: u.firstName,
                              lastName: u.lastName,
                              motherLastName: u.motherLastName || null,
                            });
                            return {
                              ...u,
                              usePersonName: checked,
                              displayName: checked ? auto : u.displayName,
                            };
                          })
                        )
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      leftIcon={<AtSign />}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={40}
                      value={extra.username}
                      placeholder={t("setup.usernameLabel")}
                      onChange={(e) =>
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) =>
                            i === idx ? { ...u, username: e.target.value } : u
                          )
                        )
                      }
                    />
                    <Input
                      leftIcon={<User />}
                      maxLength={80}
                      value={extra.displayName}
                      disabled={extra.usePersonName}
                      placeholder={t("setup.displayNameLabel")}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) =>
                            i === idx
                              ? { ...u, displayName: v, usePersonName: false }
                              : u
                          )
                        );
                      }}
                    />
                    <Input
                      leftIcon={<Lock />}
                      type="password"
                      maxLength={128}
                      value={extra.password}
                      placeholder={t("setup.passwordLabel")}
                      onChange={(e) =>
                        setAdditionalUsers((prev) =>
                          prev.map((u, i) =>
                            i === idx ? { ...u, password: e.target.value } : u
                          )
                        )
                      }
                    />
                  </div>
                  {extra.password && <PasswordStrengthMeter password={extra.password} />}
                </div>
              ))}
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
                  !adminFirstName.trim() ||
                  !adminLastName.trim() ||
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
