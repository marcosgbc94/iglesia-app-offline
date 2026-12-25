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
  Lock,
  MapPin,
  ShieldCheck,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Stepper, type StepperStep } from "@/components/ui/stepper";
import { Input } from "@/components/ui/primitives";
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

const SETUP_STEPS: StepperStep[] = [
  { id: 1, title: "Mi Iglesia", description: "Datos y logo" },
  { id: 2, title: "Usuarios", description: "Administrador" },
  { id: 3, title: "Finalizar", description: "Clave de recuperación" },
];

export const SetupWizard: React.FC<SetupWizardProps> = ({ onCompleted }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [churchName, setChurchName] = useState("");
  const [address, setAddress] = useState("");
  const [pastor, setPastor] = useState("");
  const [ccliNumber, setCcliNumber] = useState("");
  const [churchLogoDataUrl, setChurchLogoDataUrl] = useState<string | null>(null);

  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminDisplayName, setAdminDisplayName] = useState("Administrador");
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
      setError("El nombre de la iglesia es obligatorio.");
      setStep(1);
      return;
    }
    if (!adminUsername.trim()) {
      setError("El usuario del Administrador es obligatorio.");
      return;
    }
    if (isPasswordWeak(adminPassword)) {
      setError("La contraseña del Administrador es demasiado débil. Combina mayúsculas, números o símbolos.");
      return;
    }
    if (adminPassword !== adminPasswordConfirm) {
      setError("Las contraseñas del Administrador no coinciden.");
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
        adminDisplayName: adminDisplayName.trim() || "Administrador",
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
    <div className="h-screen w-screen flex items-center justify-center bg-background p-6 overflow-hidden">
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
                <h1 className="text-lg font-bold leading-tight">Hola, te damos la bienvenida</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configuración local (sin internet) de tu iglesia y usuario administrador
                </p>
              </div>
            </div>
            <RoundIconButton
              size="sm"
              tone="destructive"
              onClick={() => setExitConfirmOpen(true)}
              title="Cancelar configuración y cerrar aplicación"
              aria-label="Cancelar configuración y cerrar aplicación"
            >
              <X className="h-4 w-4" />
            </RoundIconButton>
          </div>
          <Stepper
            steps={SETUP_STEPS}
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
              <label className="text-xs font-medium">Nombre de la Iglesia *</label>
              <Input
                leftIcon={<Church />}
                value={churchName}
                onChange={(e) => setChurchName(e.target.value)}
                placeholder="Ej. Iglesia Cristiana Central"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Pastores o encargados (opcional)</label>
                <Input leftIcon={<Users />} value={pastor} onChange={(e) => setPastor(e.target.value)} placeholder="Nombre del pastor o encargado" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Número CCLI (opcional)</label>
                <Input leftIcon={<Hash />} value={ccliNumber} onChange={(e) => setCcliNumber(e.target.value)} placeholder="Ej. 1234567" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Dirección (opcional)</label>
              <Input leftIcon={<MapPin />} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Dirección del templo" />
            </div>

            {/* Optional Church Logo upload (used in Screensaver & Mi Iglesia) */}
            <div className="rounded-xl border border-border/80 bg-muted/25 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-xl border border-border/70 bg-background/80 flex items-center justify-center overflow-hidden shrink-0">
                  {churchLogoDataUrl ? (
                    <img
                      src={churchLogoDataUrl}
                      alt="Logo de la iglesia"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-muted-foreground/60" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold">Logo de la iglesia (opcional)</div>
                  <p className="text-[11px] text-muted-foreground">
                    PNG, JPG, WebP o SVG (máx. 2 MB). Se mostrará en el salvapantallas y podrás cambiarlo luego en Configuración.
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
                        setError("El logo no debe superar 2 MB.");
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
                              `El logo no debe superar 300×300 px (tu imagen mide ${img.naturalWidth}×${img.naturalHeight} px).`
                            );
                            return;
                          }
                          setChurchLogoDataUrl(dataUrl);
                          setError(null);
                        };
                        img.onerror = () => setError("No se pudo leer la imagen seleccionada.");
                        img.src = dataUrl;
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/50 text-primary hover:bg-primary/10 text-xs font-medium cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    {churchLogoDataUrl ? "Cambiar" : "Subir logo"}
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
                    Quitar
                  </Button>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => {
                  if (!churchName.trim()) {
                    setError("Ingresa el nombre de la iglesia.");
                    return;
                  }
                  setError(null);
                  setStep(2);
                }}
              >
                Continuar a Usuarios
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
                Administrador Principal (Obligatorio)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-muted-foreground">Usuario</label>
                  <Input
                    leftIcon={<AtSign />}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Nombre visible</label>
                  <Input leftIcon={<User />} value={adminDisplayName} onChange={(e) => setAdminDisplayName(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Contraseña *</label>
                  <Input
                    leftIcon={<Lock />}
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Confirmar contraseña *</label>
                  <Input
                    leftIcon={<KeyRound />}
                    type="password"
                    value={adminPasswordConfirm}
                    onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                  />
                </div>
              </div>
              <PasswordStrengthMeter password={adminPassword} />
              {adminPasswordConfirm && adminPassword !== adminPasswordConfirm && (
                <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
              )}
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/40 p-3.5 flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  Después podrás agregar más usuarios desde{" "}
                  <strong className="text-foreground">Configuración → Usuarios</strong>.
                </p>
                <p>
                  También se creará automáticamente el usuario{" "}
                  <strong className="text-foreground">Mi Iglesia</strong> (rol Visualizador, sin
                  contraseña) para proyectar rápidamente; si lo deseas, podrás asignarle una
                  contraseña en <strong className="text-foreground">Configuración</strong>.
                </p>
              </div>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                Volver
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
                {submitting ? "Inicializando..." : "Finalizar Configuración"}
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
                Guarda tu Código de Recuperación
              </div>
              <p className="text-xs text-muted-foreground">
                Este código único permite restablecer la contraseña del Administrador sin internet. Guárdalo en un lugar seguro; no volverá a mostrarse.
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
                  title={copiedRecovery ? "Código copiado" : "Copiar código al portapapeles"}
                  aria-label={copiedRecovery ? "Código copiado" : "Copiar código al portapapeles"}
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
              <Button onClick={() => onCompleted(result)}>Ir a Pantalla de Acceso</Button>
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
              {step < 3 ? "¿Cancelar configuración inicial?" : "¿Cerrar aplicación?"}
            </DialogTitle>
            <DialogDescription>
              {step < 3
                ? "Si cierras ahora antes de finalizar, se cancelará la instalación, perderás todo el progreso ingresado hasta el momento y la aplicación se cerrará."
                : "La configuración inicial ya quedó guardada. Asegúrate de haber anotado o copiado tu código de recuperación antes de cerrar la aplicación."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setExitConfirmOpen(false)}>
              Seguir aquí
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void api.exitApp()}
            >
              {step < 3 ? "Cancelar y cerrar aplicación" : "Cerrar aplicación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
