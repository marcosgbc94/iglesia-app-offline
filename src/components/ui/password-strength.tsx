import React from "react";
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

  let points = 0;
  if (password.length >= 6) points += 1;
  if (password.length >= 10) points += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (password.length < 4 || points <= 1) {
    return {
      score: 1,
      label: tCurrent("ui.passwordWeak"),
      barClass: "bg-destructive",
      textClass: "text-destructive",
    };
  }
  if (points === 2) {
    return {
      score: 2,
      label: tCurrent("ui.passwordMedium"),
      barClass: "bg-amber-500",
      textClass: "text-amber-600 dark:text-amber-400",
    };
  }
  if (points === 3) {
    return {
      score: 3,
      label: tCurrent("ui.passwordStrong"),
      barClass: "bg-emerald-500",
      textClass: "text-emerald-600 dark:text-emerald-400",
    };
  }
  return {
    score: 4,
    label: tCurrent("ui.passwordVeryStrong"),
    barClass: "bg-emerald-600",
    textClass: "text-emerald-600 dark:text-emerald-400",
  };
}

export function isPasswordWeak(password: string): boolean {
  return evaluatePasswordStrength(password).score <= 1;
}

export const PasswordStrengthMeter: React.FC<{ password: string }> = ({ password }) => {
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
      {result.score <= 1 && (
        <p className="text-[11px] text-destructive">
          {t("ui.passwordWeakHint")}
        </p>
      )}
    </div>
  );
};
