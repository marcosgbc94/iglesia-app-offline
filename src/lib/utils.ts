import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { getCurrentLocale, tCurrent, toIntlLocale } from "@/i18n";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatRelativeTimeEs(isoDate?: string | null, nowMs = Date.now()): string {
  if (!isoDate) return "fecha desconocida";
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return "fecha desconocida";

  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) return "hace unos segundos";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return diffMin === 1 ? "hace 1 minuto" : `hace ${diffMin} minutos`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return diffHours === 1 ? "hace 1 hora" : `hace ${diffHours} horas`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return diffDays === 1 ? "hace 1 día" : `hace ${diffDays} días`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return diffMonths === 1 ? "hace 1 mes" : `hace ${diffMonths} meses`;

  const diffYears = Math.floor(diffDays / 365);
  return diffYears === 1 ? "hace 1 año" : `hace ${diffYears} años`;
}

export function formatLocalDateTimeEs(isoDate?: string | null): string {
  if (!isoDate) return "Sin fecha registrada";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(isoDate?: string | null, nowMs = Date.now()): string {
  if (!isoDate) return tCurrent("time.unknownDate");
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return tCurrent("time.unknownDate");

  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) return tCurrent("time.justNow");

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return diffMin === 1
      ? tCurrent("time.minuteAgo")
      : tCurrent("time.minutesAgo", { count: diffMin });
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1
      ? tCurrent("time.hourAgo")
      : tCurrent("time.hoursAgo", { count: diffHours });
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return diffDays === 1
      ? tCurrent("time.dayAgo")
      : tCurrent("time.daysAgo", { count: diffDays });
  }

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    return diffMonths === 1
      ? tCurrent("time.monthAgo")
      : tCurrent("time.monthsAgo", { count: diffMonths });
  }

  const diffYears = Math.floor(diffDays / 365);
  return diffYears === 1
    ? tCurrent("time.yearAgo")
    : tCurrent("time.yearsAgo", { count: diffYears });
}

export function formatLocalDateTime(isoDate?: string | null): string {
  if (!isoDate) return tCurrent("time.noDateRecorded");
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleString(toIntlLocale(getCurrentLocale()), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
