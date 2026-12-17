import React, { useState } from "react";
import { AtSign, Church, Hash, KeyRound, Lock, MapPin, Plus, ShieldCheck, Trash2, User, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import type { SetupInitialResult, UserRole } from "@/types/models";

interface SetupWizardProps {
  onCompleted: (result: SetupInitialResult) => void;
}

interface PendingUser {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({ onCompleted }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [churchName, setChurchName] = useState("");
  const [address, setAddress] = useState("");
  const [pastor, setPastor] = useState("");
  const [ccliNumber, setCcliNumber] = useState("");

  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminDisplayName, setAdminDisplayName] = useState("Administrador");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");
  const [additionalUsers, setAdditionalUsers] = useState<PendingUser[]>([]);
  const [newUser, setNewUser] = useState<PendingUser & { passwordConfirm: string }>({
    username: "",
    displayName: "",
    password: "",
    passwordConfirm: "",
    role: "Editor",
  });

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SetupInitialResult | null>(null);

  const handleAddUser = () => {
    if (!newUser.username.trim() || !newUser.displayName.trim()) {
      setError("Cada perfil adicional requiere usuario y nombre visible.");
      return;
    }
    if (isPasswordWeak(newUser.password)) {
      setError("La contraseña del perfil adicional es demasiado débil. Combina mayúsculas, números o símbolos.");
      return;
    }
    if (newUser.password !== newUser.passwordConfirm) {
      setError("Las contraseñas del perfil adicional no coinciden.");
      return;
    }
    setAdditionalUsers((prev) => [
      ...prev,
      {
        username: newUser.username,
        displayName: newUser.displayName,
        password: newUser.password,
        role: newUser.role,
      },
    ]);
    setNewUser({ username: "", displayName: "", password: "", passwordConfirm: "", role: "Editor" });
    setError(null);
  };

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
        additionalUsers,
      });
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
      <div className="w-full max-w-2xl rounded-xl border bg-card p-6 shadow-lg space-y-5">
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Himnario"
              className="h-10 w-10 rounded-lg object-contain shrink-0"
            />
            <div>
              <h1 className="text-lg font-bold">Asistente de Primera Ejecución</h1>
              <p className="text-xs text-muted-foreground">
                Configuración 100% offline de tu iglesia local y perfiles de acceso
              </p>
            </div>
          </div>
          <Badge>Paso {step} de 3</Badge>
        </div>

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
            <div className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
              Al finalizar se creará automáticamente la cuenta común obligatoria <strong>&quot;Mi Iglesia&quot;</strong>{" "}
              (rol Visualizador, sin contraseña por defecto) para proyectar en un clic.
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
                Continuar a Perfiles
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
                  <Input leftIcon={<AtSign />} value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} />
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

            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <UserPlus className="h-4 w-4 text-primary" />
                Perfiles Adicionales (Opcional)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  leftIcon={<AtSign />}
                  placeholder="Usuario"
                  value={newUser.username}
                  onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))}
                />
                <Input
                  leftIcon={<User />}
                  placeholder="Nombre visible"
                  value={newUser.displayName}
                  onChange={(e) => setNewUser((p) => ({ ...p, displayName: e.target.value }))}
                />
                <Input
                  leftIcon={<Lock />}
                  type="password"
                  placeholder="Contraseña"
                  value={newUser.password}
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                />
                <div className="flex gap-1.5">
                  <Input
                    leftIcon={<KeyRound />}
                    type="password"
                    placeholder="Confirmar"
                    value={newUser.passwordConfirm}
                    onChange={(e) => setNewUser((p) => ({ ...p, passwordConfirm: e.target.value }))}
                  />
                  <select
                    className="h-8 w-24 rounded-md border border-input bg-background px-2 text-xs"
                    value={newUser.role}
                    onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as UserRole }))}
                  >
                    <option value="Editor">Editor</option>
                    <option value="Administrator">Admin</option>
                    <option value="Viewer">Visualizador</option>
                  </select>
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    onClick={handleAddUser}
                    disabled={
                      !newUser.username.trim() ||
                      !newUser.displayName.trim() ||
                      isPasswordWeak(newUser.password) ||
                      newUser.password !== newUser.passwordConfirm
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <PasswordStrengthMeter password={newUser.password} />
              {additionalUsers.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {additionalUsers.map((u, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs bg-muted/40 px-2.5 py-1.5 rounded">
                      <span>
                        <strong>{u.displayName}</strong> (@{u.username}) — {u.role}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setAdditionalUsers((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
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
              </Button>
            </div>
          </div>
        )}

        {step === 3 && result && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-500">
                <KeyRound className="h-4 w-4" />
                Guarda tu Código de Recuperación Offline
              </div>
              <p className="text-xs text-muted-foreground">
                Este código único permite restablecer la contraseña del Administrador sin internet. Guárdalo en un lugar seguro; no volverá a mostrarse.
              </p>
              <div className="font-mono text-xl font-bold tracking-widest text-center py-3 rounded bg-background border select-all">
                {result.recoveryCode}
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => onCompleted(result)}>Ir a Pantalla de Acceso</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
