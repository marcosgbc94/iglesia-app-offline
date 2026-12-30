import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { tCurrent, useT } from "@/i18n";

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, label: "", barClass: "bg-muted", textClass: "text-muted-foreground" };
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (password.length < 8 || !hasUpper || !hasLower || !hasDigit) {
    return {
      score: 1,
      label: tCurrent("ui.passwordWeak"),
      barClass: "bg-destructive",
      textClass: "text-destructive",
    };
  }
  if (password.length >= 10 && hasSymbol) {
    return {
      score: 4,
      label: tCurrent("ui.passwordVeryStrong"),
      barClass: "bg-emerald-600",
      textClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  if (password.length >= 10 || hasSymbol) {
    return {
      score: 3,
      label: tCurrent("ui.passwordStrong"),
      barClass: "bg-emerald-500",
      textClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  return {
    score: 2,
    label: tCurrent("ui.passwordMedium"),
    barClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
  };
}

export function isPasswordWeak(password: string): boolean {
  return evaluatePasswordStrength(password).score <= 1;
}

export function isPasswordPolicyBlocked(password: string, requireStrong = true): boolean {
  if (!password) return true;
  if (!requireStrong) return password.length < 4;
  return isPasswordWeak(password);
}

export function useStrongPasswordRequired(): boolean {
  const [requireStrong, setRequireStrong] = useState(true);

  useEffect(() => {
    const load = () => {
      void api
        .listSystemParameters()
        .then((params) => {
          const p = params.find((item) => item.key === "exigir_clave_fuerte");
          if (p) {
            setRequireStrong(p.value.trim().toLowerCase() === "true");
          }
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("himnario:system-params-updated", load);
    return () => window.removeEventListener("himnario:system-params-updated", load);
  }, []);

  return requireStrong;
}

export const PasswordStrengthMeter: React.FC<{
  password: string;
  requireStrong?: boolean;
}> = ({ password, requireStrong = true }) => {
  const { t } = useT();
  if (!password) return null;
  const result = evaluatePasswordStrength(password);

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= level ? result.barClass : "bg-muted"
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">{t("ui.passwordStrengthLabel")}</span>
        <span className={`font-semibold ${result.textClass}`}>{result.label}</span>
      </div>
      {requireStrong && result.score <= 1 && (
        <p className="text-[11px] text-destructive">
          {t("ui.passwordWeakHint")}
        </p>
      )}
    </div>
  );
};
