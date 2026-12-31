import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CopyPlus,
  DoorOpen,
  ExternalLink,
  FileDown,
  Heart,
  History,
  ListMusic,
  Loader2,
  MapPin,
  Mic2,
  Monitor,
  Music,
  Plus,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { normalizeSearchText, sanitizeFilename } from "@/lib/utils";
import {
  findDuplicatePeopleInEvent,
  findSpaceConflicts,
  formatTimeRange,
} from "@/lib/plannerHelpers";
import {
  exportPlannerProgramPdfBytes,
  printPlannerProgram,
  type PlannerProgramOptions,
} from "@/lib/plannerProgramPdf";
import { toIntlLocale, useT } from "@/i18n";
import { useAppStore } from "@/stores/useAppStore";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { formatPersonDisplay } from "@/features/settings/PeopleSectionPanel";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShortcutKbd } from "@/components/ui/kbd";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { Badge, Textarea } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  ChurchMinistry,
  ChurchSchedule,
  ChurchSpace,
  Person,
  PersonReference,
  PlannerEvent,
  PlannerEventType,
  PlannerPersonRef,
  PlannerRoleType,
  ServiceEmittedActivity,
  Setlist,
} from "@/types/models";

const EVENT_TYPES: PlannerEventType[] = [
  "culto",
  "oracion",
  "estudio",
  "ensayo",
  "jovenes",
  "especial",
  "otro",
];

const ROLE_TYPES: PlannerRoleType[] = [
  "coordinacion",
  "predicacion",
  "alabanza",
  "audiovisual",
  "camaras",
  "sonido",
  "transmision",
  "ujieres",
  "oracion",
  "ofrenda",
  "ninos",
  "otro",
];

interface DraftRoleBlock {
  tempId: string;
  roleType: string;
  label: string;
  notes: string;
  personUuids: string[];
  externalPeople: string[];
  externalDraft: string;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatIsoDateLabel(isoDate: string, locale: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function formatRelativeEventTime(
  isoDate: string | null | undefined,
  startTime: string | null | undefined,
  locale: string
): { label: string; isPast: boolean; isToday: boolean } | null {
  if (!isoDate) return null;
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const eventDayStart = new Date(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.round((eventDayStart.getTime() - todayStart.getTime()) / 86_400_000);

  const rtf = new Intl.RelativeTimeFormat(toIntlLocale(locale), { numeric: "auto" });

  if (diffDays === 0) {
    if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
      const [hh, mm] = startTime.split(":").map(Number);
      const eventDateTime = new Date(parts[0], parts[1] - 1, parts[2], hh, mm);
      const diffMinutes = Math.round((eventDateTime.getTime() - now.getTime()) / 60_000);
      if (Math.abs(diffMinutes) >= 60) {
        const diffHours = Math.round(diffMinutes / 60);
        return { label: rtf.format(diffHours, "hour"), isPast: diffHours < 0, isToday: true };
      }
      if (Math.abs(diffMinutes) >= 1) {
        return { label: rtf.format(diffMinutes, "minute"), isPast: diffMinutes < 0, isToday: true };
      }
    }
    return { label: rtf.format(0, "day"), isPast: false, isToday: true };
  }

  const absDays = Math.abs(diffDays);
  const isPast = diffDays < 0;
  let label: string;
  if (absDays < 7) {
    label = rtf.format(diffDays, "day");
  } else if (absDays < 30) {
    const weeks = Math.round(diffDays / 7);
    label = rtf.format(weeks, "week");
  } else if (absDays < 365) {
    const months = Math.round(diffDays / 30);
    label = rtf.format(months, "month");
  } else {
    const years = Math.round(diffDays / 365);
    label = rtf.format(years, "year");
  }
  return { label, isPast, isToday: false };
}

function formatPersonShort(
  p: Pick<PlannerPersonRef, "firstName" | "lastName" | "motherLastName" | "reference">,
  refFn: (r: PersonReference) => string
): string {
  const name = [p.firstName, p.lastName, p.motherLastName]
    .map((s) => (s ?? "").trim())
    .filter((s) => s.length > 0 && s !== "-")
    .join(" ");
  return `${refFn(p.reference)} ${name}`.trim();
}

function getPersonInitials(name: string): string {
  const parts = name
    .replace(/^(Hno\.|Hna\.|Visita)\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getCalendarTileParts(isoDate: string | null | undefined, locale: string) {
  if (!isoDate) return null;
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const intl = toIntlLocale(locale);
  return {
    day: String(parts[2]).padStart(2, "0"),
    month: new Intl.DateTimeFormat(intl, { month: "short" })
      .format(d)
      .replace(/\.$/, "")
      .toUpperCase(),
    weekday: new Intl.DateTimeFormat(intl, { weekday: "short" })
      .format(d)
      .replace(/\.$/, ""),
  };
}

function getEventTypeBadgeClass(type: string): string {
  switch (type) {
    case "culto":
      return "bg-primary/15 text-primary border-primary/30";
    case "oracion":
      return "bg-violet-500/15 text-violet-500 border-violet-500/30";
    case "estudio":
      return "bg-sky-500/15 text-sky-500 border-sky-500/30";
    case "ensayo":
      return "bg-amber-500/15 text-amber-500 border-amber-500/30";
    case "jovenes":
      return "bg-emerald-500/15 text-emerald-500 border-emerald-500/30";
    case "especial":
      return "bg-pink-500/15 text-pink-500 border-pink-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getEventDotClass(type: string): string {
  switch (type) {
    case "culto":
      return "bg-primary";
    case "oracion":
      return "bg-violet-500";
    case "estudio":
      return "bg-sky-500";
    case "ensayo":
      return "bg-amber-500";
    case "jovenes":
      return "bg-emerald-500";
    case "especial":
      return "bg-pink-500";
    default:
      return "bg-muted-foreground";
  }
}

function renderRoleIcon(roleType: string): React.ReactNode {
  switch (roleType) {
    case "coordinacion":
      return <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />;
    case "predicacion":
      return <BookOpen className="h-3.5 w-3.5 text-sky-500 shrink-0" />;
    case "alabanza":
      return <Music className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    case "audiovisual":
      return <Monitor className="h-3.5 w-3.5 text-indigo-500 shrink-0" />;
    case "camaras":
      return <Camera className="h-3.5 w-3.5 text-rose-500 shrink-0" />;
    case "sonido":
      return <Volume2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />;
    case "transmision":
      return <Radio className="h-3.5 w-3.5 text-red-500 shrink-0" />;
    case "oracion":
      return <Heart className="h-3.5 w-3.5 text-violet-500 shrink-0" />;
    case "ujieres":
      return <Users className="h-3.5 w-3.5 text-teal-500 shrink-0" />;
    case "ofrenda":
      return <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    case "ninos":
      return <Users className="h-3.5 w-3.5 text-pink-500 shrink-0" />;
    default:
      return <Mic2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />;
  }
}

export const PlannerWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const { activeUser, church, setActiveTab, setSelectedSetlistUuid, setBreadcrumbSubLabel } =
    useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const canEdit = activeUser?.role === "Administrator" || activeUser?.role === "Editor";

  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [churchSchedules, setChurchSchedules] = useState<ChurchSchedule[]>([]);
  const [churchMinistries, setChurchMinistries] = useState<ChurchMinistry[]>([]);
  const [churchSpaces, setChurchSpaces] = useState<ChurchSpace[]>([]);
  const [showTrash, setShowTrash] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [eventPage, setEventPage] = useState(1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const eventsListRef = useRef<HTMLDivElement | null>(null);

  const todayIso = useMemo(() => getTodayIso(), []);
  const nowDate = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedEventUuid, setSelectedEventUuid] = useState<string | null>(null);

  const { pageSize: eventPageSize } = useAutoPageSize(eventsListRef, {
    rowHeight: 62,
    minRows: 3,
    maxRows: 50,
    fallback: 6,
    paddingY: 16,
    reattachKey: `${showTrash}-${selectedDate ?? "month"}`,
  });

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftType, setDraftType] = useState<string>("culto");
  const [draftDate, setDraftDate] = useState("");
  const [draftStartTime, setDraftStartTime] = useState("");
  const [draftEndTime, setDraftEndTime] = useState("");
  const [draftSpaceUuid, setDraftSpaceUuid] = useState("__none__");
  const [draftAddress, setDraftAddress] = useState("");
  const [draftCoordinatorUuid, setDraftCoordinatorUuid] = useState("__none__");
  const [draftSetlistUuid, setDraftSetlistUuid] = useState("__none__");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftBlocks, setDraftBlocks] = useState<DraftRoleBlock[]>([]);
  const [saving, setSaving] = useState(false);

  // Service emitted activity modal (only for eventType === "culto")
  const [emittedModalOpen, setEmittedModalOpen] = useState(false);
  const [emittedLoading, setEmittedLoading] = useState(false);
  const [emittedData, setEmittedData] = useState<ServiceEmittedActivity | null>(null);

  const refLabel = (ref: PersonReference) =>
    ref === "hna"
      ? t("people.refHna")
      : ref === "visita"
        ? t("people.refVisita")
        : t("people.refHno");

  const eventTypeLabel = (type: string) => {
    switch (type) {
      case "culto":
        return t("planner.typeCulto");
      case "oracion":
        return t("planner.typeOracion");
      case "estudio":
        return t("planner.typeEstudio");
      case "ensayo":
        return t("planner.typeEnsayo");
      case "jovenes":
        return t("planner.typeJovenes");
      case "especial":
        return t("planner.typeEspecial");
      default:
        return t("planner.typeOtro");
    }
  };

  const roleTypeLabel = (role: string) => {
    switch (role) {
      case "coordinacion":
        return t("planner.roleCoordinacion");
      case "predicacion":
        return t("planner.rolePredicacion");
      case "alabanza":
        return t("planner.roleAlabanza");
      case "audiovisual":
        return t("planner.roleAudiovisual");
      case "camaras":
        return t("planner.roleCamaras");
      case "sonido":
        return t("planner.roleSonido");
      case "transmision":
        return t("planner.roleTransmision");
      case "ujieres":
        return t("planner.roleUjieres");
      case "oracion":
        return t("planner.roleOracion");
      case "ofrenda":
        return t("planner.roleOfrenda");
      case "ninos":
        return t("planner.roleNinos");
      default:
        return t("planner.roleOtro");
    }
  };

  const loadAll = async (trash = showTrash, preferredUuid?: string | null) => {
    try {
      const [evList, ppl, sls, scheds, mins, spcs] = await Promise.all([
        api.listPlannerEvents(trash),
        api.listPeople(false).catch(() => []),
        api.listSetlists().catch(() => []),
        api.listChurchSchedules().catch(() => []),
        api.listChurchMinistries().catch(() => []),
        api.listChurchSpaces().catch(() => []),
      ]);
      setEvents(evList);
      setPeople(ppl);
      setSetlists(sls);
      setChurchSchedules(scheds);
      setChurchMinistries(mins);
      setChurchSpaces(spcs);
      if (preferredUuid !== undefined) {
        setSelectedEventUuid(preferredUuid);
      } else {
        setSelectedEventUuid((prev) =>
          prev && evList.some((e) => e.uuid === prev) ? prev : null
        );
      }
    } catch (err) {
      showErrorDialog(t("planner.loadError"), err);
    }
  };

  useEffect(() => {
    void loadAll(showTrash);
  }, [showTrash]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.uuid === selectedEventUuid) ?? null,
    [events, selectedEventUuid]
  );

  const selectedEventSpaceConflicts = useMemo(
    () => (showTrash || !selectedEvent ? [] : findSpaceConflicts(selectedEvent, events)),
    [showTrash, selectedEvent, events]
  );

  const selectedEventDuplicatePeople = useMemo(
    () =>
      selectedEvent
        ? findDuplicatePeopleInEvent(selectedEvent, (p) => formatPersonShort(p, refLabel))
        : [],
    [selectedEvent, t]
  );

  useEffect(() => {
    setBreadcrumbSubLabel(
      selectedEvent
        ? {
            tab: "planner",
            label: selectedEvent.title,
            onTabClick: () => {
              const now = new Date();
              setSelectedEventUuid(null);
              setSelectedDate(null);
              setShowTrash(false);
              setViewYear(now.getFullYear());
              setViewMonth(now.getMonth());
            },
          }
        : null
    );
    return () => setBreadcrumbSubLabel(null);
  }, [selectedEvent?.uuid, selectedEvent?.title, setBreadcrumbSubLabel]);

  // Map YYYY-MM-DD -> PlannerEvent[]
  const eventsByDate = useMemo(() => {
    const map = new Map<string, PlannerEvent[]>();
    for (const ev of events) {
      if (!ev.eventDate) continue;
      const list = map.get(ev.eventDate) ?? [];
      list.push(ev);
      map.set(ev.eventDate, list);
    }
    return map;
  }, [events]);

  // Build calendar grid (Monday-first)
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> Monday-first offset 0..6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const cells: { iso: string; day: number; inMonth: boolean }[] = [];

    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const prevDate = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        iso: toIsoDate(prevDate.getFullYear(), prevDate.getMonth(), d),
        day: d,
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, d),
        day: d,
        inMonth: true,
      });
    }
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const nextDate = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({
        iso: toIsoDate(nextDate.getFullYear(), nextDate.getMonth(), nextDay),
        day: nextDay,
        inMonth: false,
      });
      nextDay += 1;
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = useMemo(() => {
    const label = new Intl.DateTimeFormat(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    }).format(new Date(viewYear, viewMonth, 1));
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [viewYear, viewMonth, locale]);

  const weekdayLabels = useMemo(() => {
    // 2024-01-01 was a Monday
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(2024, 0, 1 + idx);
      return new Intl.DateTimeFormat(toIntlLocale(locale), { weekday: "narrow" }).format(d);
    });
  }, [locale]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;

  const hasSearchOrFilter = searchQuery.trim().length > 0 || typeFilter !== "all";

  const visibleEvents = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    let base: PlannerEvent[];
    if (showTrash || q) {
      base = events;
    } else if (selectedDate) {
      base = events.filter((e) => e.eventDate === selectedDate);
    } else {
      const inMonth = events.filter((e) => e.eventDate?.startsWith(monthPrefix));
      const undated = events.filter((e) => !e.eventDate);
      base = [...inMonth, ...undated];
    }

    if (typeFilter !== "all") {
      base = base.filter((e) => e.eventType === typeFilter);
    }

    if (!q) return base;

    return base.filter((ev) => {
      const haystackParts: string[] = [
        ev.title,
        eventTypeLabel(ev.eventType),
        ev.address ?? "",
        ev.notes ?? "",
        ev.setlistName ?? "",
        ev.eventDate ?? "",
      ];
      if (ev.coordinator) {
        haystackParts.push(
          ev.coordinator.firstName,
          ev.coordinator.lastName,
          ev.coordinator.motherLastName ?? ""
        );
      }
      for (const b of ev.blocks) {
        haystackParts.push(roleTypeLabel(b.roleType), b.label ?? "", b.notes ?? "");
        for (const p of b.people) {
          haystackParts.push(p.firstName, p.lastName, p.motherLastName ?? "");
        }
        for (const ext of b.externalPeople ?? []) {
          haystackParts.push(ext);
        }
      }
      return normalizeSearchText(haystackParts.join(" ")).includes(q);
    });
  }, [events, showTrash, selectedDate, monthPrefix, searchQuery, typeFilter, locale]);

  const totalEventPages = Math.max(1, Math.ceil(visibleEvents.length / eventPageSize));

  useEffect(() => {
    if (eventPage > totalEventPages) {
      setEventPage(totalEventPages);
    }
  }, [eventPage, totalEventPages]);

  const paginatedEvents = useMemo(() => {
    const start = (eventPage - 1) * eventPageSize;
    return visibleEvents.slice(start, start + eventPageSize);
  }, [visibleEvents, eventPage, eventPageSize]);

  const handleSearchToListKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = eventsListRef.current?.querySelectorAll<HTMLElement>('[data-planner-item="true"]');
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleEventItemKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    onActivate: () => void
  ) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      eventsListRef.current?.querySelectorAll<HTMLElement>('[data-planner-item="true"]') ?? []
    );
    const idx = items.indexOf(e.currentTarget);
    if (idx < 0) return;
    e.preventDefault();
    if (e.key === "ArrowDown") {
      const next = items[idx + 1];
      if (next) {
        next.focus();
        next.scrollIntoView({ block: "nearest" });
      }
    } else {
      const prev = items[idx - 1];
      if (prev) {
        prev.focus();
        prev.scrollIntoView({ block: "nearest" });
      } else {
        searchInputRef.current?.focus();
      }
    }
  };

  const stepMonth = (delta: -1 | 1) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(null);
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayIso);
    const todayEvents = eventsByDate.get(todayIso);
    if (todayEvents && todayEvents.length > 0) {
      setSelectedEventUuid(todayEvents[0].uuid);
    }
  };

  const openCreateModal = (presetDate?: string | null) => {
    setEditingUuid(null);
    setDraftTitle("");
    setDraftType("culto");
    setDraftDate(presetDate ?? selectedDate ?? "");
    setDraftStartTime("");
    setDraftEndTime("");
    setDraftSpaceUuid("__none__");
    setDraftAddress("");
    setDraftCoordinatorUuid("__none__");
    setDraftSetlistUuid("__none__");
    setDraftNotes("");
    setDraftBlocks([
      { tempId: `blk-${Date.now()}-1`, roleType: "coordinacion", label: "", notes: "", personUuids: [], externalPeople: [], externalDraft: "" },
      { tempId: `blk-${Date.now()}-2`, roleType: "predicacion", label: "", notes: "", personUuids: [], externalPeople: [], externalDraft: "" },
      { tempId: `blk-${Date.now()}-3`, roleType: "alabanza", label: "", notes: "", personUuids: [], externalPeople: [], externalDraft: "" },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (ev: PlannerEvent, asDuplicate = false) => {
    setEditingUuid(asDuplicate ? null : ev.uuid);
    setDraftTitle(asDuplicate ? `${ev.title} (${t("alertsExtra.copySuffix")})` : ev.title);
    setDraftType(ev.eventType);
    setDraftDate(asDuplicate ? "" : (ev.eventDate ?? ""));
    setDraftStartTime(ev.startTime ?? "");
    setDraftEndTime(ev.endTime ?? "");
    setDraftSpaceUuid(ev.spaceUuid ?? "__none__");
    setDraftAddress(ev.address ?? "");
    setDraftCoordinatorUuid(ev.coordinatorPersonUuid ?? "__none__");
    setDraftSetlistUuid(ev.setlistUuid ?? "__none__");
    setDraftNotes(ev.notes ?? "");
    setDraftBlocks(
      ev.blocks.map((b, idx) => ({
        tempId: `blk-${Date.now()}-${idx}`,
        roleType: b.roleType,
        label: b.label ?? "",
        notes: b.notes ?? "",
        personUuids: b.people.map((p) => p.uuid),
        externalPeople: b.externalPeople ?? [],
        externalDraft: "",
      }))
    );
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    setSaving(true);
    try {
      const saved = await api.savePlannerEvent({
        uuid: editingUuid,
        title: draftTitle.trim(),
        eventType: draftType,
        eventDate: draftDate.trim() || null,
        startTime: draftStartTime.trim() || null,
        endTime: draftEndTime.trim() || null,
        spaceUuid: draftSpaceUuid === "__none__" ? null : draftSpaceUuid,
        address: draftAddress.trim() || null,
        coordinatorPersonUuid: draftCoordinatorUuid === "__none__" ? null : draftCoordinatorUuid,
        setlistUuid: draftSetlistUuid === "__none__" ? null : draftSetlistUuid,
        notes: draftNotes.trim() || null,
        blocks: draftBlocks.map((b) => {
          const pendingExternal = b.externalDraft.trim();
          const externals = pendingExternal
            ? [...b.externalPeople, pendingExternal]
            : b.externalPeople;
          return {
            roleType: b.roleType,
            label: b.label.trim() || null,
            notes: b.notes.trim() || null,
            personUuids: b.personUuids,
            externalPeople: externals,
          };
        }),
      });
      notifySuccess(
        editingUuid ? t("planner.updatedTitle") : t("planner.createdTitle"),
        saved.title
      );
      setModalOpen(false);
      if (saved.eventDate) {
        const [y, m] = saved.eventDate.split("-").map(Number);
        if (Number.isFinite(y) && Number.isFinite(m)) {
          setViewYear(y);
          setViewMonth(m - 1);
          setSelectedDate(saved.eventDate);
        }
      }
      await loadAll(false, saved.uuid);
      if (showTrash) setShowTrash(false);
    } catch (err) {
      showErrorDialog(t("planner.saveError"), err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: PlannerEvent) => {
    const ok = await confirmAction({
      title: t("planner.deleteConfirmTitle", { title: ev.title }),
      description: t("planner.deleteConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deletePlannerEvent(ev.uuid);
      notifySuccess(t("planner.deletedTitle"), ev.title);
      await loadAll(showTrash, selectedEventUuid === ev.uuid ? null : selectedEventUuid);
    } catch (err) {
      showErrorDialog(t("planner.deleteError"), err);
    }
  };

  const handleRestore = async (ev: PlannerEvent) => {
    const ok = await confirmAction({
      title: t("planner.restoreConfirmTitle", { title: ev.title }),
      description: t("planner.restoreConfirmDesc"),
      confirmLabel: t("planner.restoreBtn"),
    });
    if (!ok) return;
    try {
      await api.restorePlannerEvent(ev.uuid);
      notifySuccess(t("planner.restoredTitle"), ev.title);
      await loadAll(showTrash);
    } catch (err) {
      showErrorDialog(t("planner.restoreError"), err);
    }
  };

  const activeChurchSchedules = useMemo(
    () => churchSchedules.filter((s) => s.active),
    [churchSchedules]
  );

  const activeChurchMinistries = useMemo(
    () =>
      churchMinistries.filter(
        (m) => m.active && (m.leaders.length > 0 || m.members.length > 0)
      ),
    [churchMinistries]
  );

  const dayShortNames = useMemo(
    () => [
      t("churchAdmin.dayMon"),
      t("churchAdmin.dayTue"),
      t("churchAdmin.dayWed"),
      t("churchAdmin.dayThu"),
      t("churchAdmin.dayFri"),
      t("churchAdmin.daySat"),
      t("churchAdmin.daySun"),
    ],
    [t]
  );

  const buildProgramOptions = (ev: PlannerEvent): PlannerProgramOptions => ({
    churchName: church?.name || t("nav.church"),
    eventTitle: ev.title,
    eventTypeLabel: eventTypeLabel(ev.eventType),
    dateLabel: ev.eventDate ? formatIsoDateLabel(ev.eventDate, locale) : null,
    timeLabel: ev.startTime ? `${ev.startTime}${ev.endTime ? ` - ${ev.endTime}` : ""}` : null,
    address: [ev.spaceName, ev.address].filter(Boolean).join(" — ") || null,
    coordinator: ev.coordinator ? formatPersonShort(ev.coordinator, refLabel) : null,
    setlistName: ev.setlistName ?? null,
    notes: ev.notes ?? null,
    blocks: ev.blocks.map((b) => ({
      heading: b.label
        ? `${roleTypeLabel(b.roleType)} (${b.label})`
        : roleTypeLabel(b.roleType),
      people: [
        ...b.people.map((p) => formatPersonShort(p, refLabel)),
        ...(b.externalPeople ?? []).map((ext) => `${ext} (${t("planner.externalBadge")})`),
      ],
      notes: b.notes ?? null,
    })),
    labels: {
      programSubtitle: t("planner.programSubtitle"),
      coordinator: t("planner.coordinatorLabel"),
      address: t("planner.addressLabel"),
      setlist: t("planner.linkedSetlistLabel"),
      team: t("planner.teamHeading"),
      notes: t("planner.notesLabel"),
      unassigned: t("planner.unassigned"),
    },
  });

  const handleExportProgramPdf = async (ev: PlannerEvent) => {
    try {
      const safeName = sanitizeFilename(ev.title, "programa");
      const targetPath = await saveFileDialog({
        defaultPath: `${safeName}_programa.pdf`,
        filters: [{ name: t("setlistsExtra.pdfFilterName"), extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      const pdfBytes = exportPlannerProgramPdfBytes(buildProgramOptions(ev));
      await writeFile(targetPath, pdfBytes);
      notifySuccess(
        t("planner.programPdfExportedTitle"),
        t("planner.programPdfExportedDesc", { path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("planner.programPdfError"), err);
    }
  };

  const handlePrintProgram = (ev: PlannerEvent) => {
    try {
      printPlannerProgram(buildProgramOptions(ev));
    } catch (err) {
      showErrorDialog(t("planner.programPrintError"), err);
    }
  };

  const handleOpenEmittedActivity = async (ev: PlannerEvent) => {
    setEmittedModalOpen(true);
    setEmittedData(null);
    if (!ev.eventDate) {
      setEmittedLoading(false);
      return;
    }
    setEmittedLoading(true);
    try {
      const res = await api.getServiceEmittedActivity(
        ev.eventDate,
        ev.startTime ?? null,
        ev.endTime ?? null
      );
      setEmittedData(res);
    } catch (err) {
      showErrorDialog(t("planner.emittedLoadError"), err);
      setEmittedModalOpen(false);
    } finally {
      setEmittedLoading(false);
    }
  };

  const handleCopySummary = async (ev: PlannerEvent) => {
    const lines: string[] = [];
    lines.push(`*${ev.title}* (${eventTypeLabel(ev.eventType)})`);
    if (ev.eventDate) {
      const timePart = ev.startTime
        ? ` · ${ev.startTime}${ev.endTime ? ` - ${ev.endTime}` : ""}`
        : "";
      lines.push(`📅 ${formatIsoDateLabel(ev.eventDate, locale)}${timePart}`);
    } else if (ev.startTime) {
      lines.push(`🕒 ${ev.startTime}${ev.endTime ? ` - ${ev.endTime}` : ""}`);
    }
    if (ev.spaceName) {
      lines.push(`🏛️ ${t("planner.summarySpaceLabel")}: ${ev.spaceName}`);
    }
    if (ev.address) {
      lines.push(`📍 ${ev.address}`);
    }
    if (ev.coordinator) {
      lines.push(
        `👤 ${t("planner.coordinatorLabel")}: ${formatPersonShort(ev.coordinator, refLabel)}`
      );
    }
    if (ev.setlistName) {
      lines.push(`🎵 ${t("planner.linkedSetlistLabel")}: ${ev.setlistName}`);
    }
    if (ev.blocks.length > 0) {
      lines.push("");
      lines.push(`*${t("planner.teamHeading")}*`);
      for (const b of ev.blocks) {
        const heading = b.label
          ? `${roleTypeLabel(b.roleType)} (${b.label})`
          : roleTypeLabel(b.roleType);
        const allNames = [
          ...b.people.map((p) => formatPersonShort(p, refLabel)),
          ...(b.externalPeople ?? []),
        ];
        const names = allNames.length > 0 ? allNames.join(", ") : t("planner.unassigned");
        lines.push(`• ${heading}: ${names}`);
        if (b.notes) lines.push(`  _${b.notes}_`);
      }
    }
    if (ev.notes) {
      lines.push("");
      lines.push(`📝 ${ev.notes}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      notifySuccess(t("planner.copiedTitle"), t("planner.copiedDesc"));
    } catch {
      // ignore
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[clamp(350px,27vw,430px)_minmax(0,1fr)] gap-5 overflow-y-auto lg:overflow-hidden">
          {/* LEFT ISLAND: Calendar + Events List */}
          <Card className="lg:h-full min-h-0 flex flex-col overflow-hidden">
            <CardHeader className="h-[56px] py-0">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">{t("nav.planner")}</CardTitle>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                  {events.length}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {canEdit && (
                  <>
                    <RoundIconButton
                      size="sm"
                      active={showTrash}
                      tone="destructive"
                      onClick={() => setShowTrash((v) => !v)}
                      title={showTrash ? t("people.backToActive") : t("people.viewTrash")}
                      aria-label={showTrash ? t("people.backToActive") : t("people.viewTrash")}
                    >
                      <History className="h-3.5 w-3.5" />
                    </RoundIconButton>
                    {!showTrash && (
                      <RoundIconButton
                        size="sm"
                        active
                        tone="primary"
                        onClick={() => openCreateModal()}
                        title={t("planner.newEventBtn")}
                        aria-label={t("planner.newEventBtn")}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    )}
                  </>
                )}
              </div>
            </CardHeader>

            {/* Scrollable Body (Calendar + Day Bar + Search + Events List) so short screens never crush the list */}
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
            {/* Interactive Monthly Calendar */}
            {!showTrash && (
              <div className="px-3.5 pt-2 pb-2.5 border-b border-border/60 shrink-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold truncate">{monthLabel}</div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px]"
                      onClick={goToday}
                    >
                      {t("planner.todayBtn")}
                    </Button>
                    <RoundIconButton
                      size="sm"
                      className="h-6 w-6"
                      onClick={() => stepMonth(-1)}
                      aria-label={t("planner.prevMonth")}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </RoundIconButton>
                    <RoundIconButton
                      size="sm"
                      className="h-6 w-6"
                      onClick={() => stepMonth(1)}
                      aria-label={t("planner.nextMonth")}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {weekdayLabels.map((wd, i) => (
                    <div
                      key={i}
                      className="text-[10px] font-semibold text-muted-foreground uppercase py-0.5"
                    >
                      {wd}
                    </div>
                  ))}
                  {calendarDays.map((cell) => {
                    const dayEvents = eventsByDate.get(cell.iso) ?? [];
                    const isToday = cell.iso === todayIso;
                    const isSelected = cell.iso === selectedDate;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => {
                          if (selectedDate === cell.iso) {
                            setSelectedDate(null);
                          } else {
                            setSelectedDate(cell.iso);
                            setSelectedEventUuid(dayEvents.length > 0 ? dayEvents[0].uuid : null);
                          }
                        }}
                        className={`relative h-8 rounded-lg flex flex-col items-center justify-center text-[11px] tabular-nums transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground font-bold shadow-sm"
                            : isToday
                              ? "ring-1 ring-primary/60 bg-primary/10 text-primary font-semibold"
                              : cell.inMonth
                                ? "text-foreground hover:bg-accent/60"
                                : "text-muted-foreground/45 hover:bg-accent/30"
                        }`}
                      >
                        <span className="leading-none">{cell.day}</span>
                        {dayEvents.length > 0 && (
                          <span className="flex items-center gap-0.5 mt-0.5">
                            {dayEvents.slice(0, 3).map((ev) => (
                              <span
                                key={ev.uuid}
                                className={`h-1 w-1 rounded-full ${
                                  isSelected
                                    ? "bg-primary-foreground"
                                    : getEventDotClass(ev.eventType)
                                }`}
                              />
                            ))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Events list header when day is selected */}
            {selectedDate && !showTrash && (
              <div className="px-3.5 py-2 border-b border-border/50 bg-muted/20 flex items-center justify-between gap-2 text-[11px] shrink-0">
                <span className="font-semibold text-foreground truncate">
                  {formatIsoDateLabel(selectedDate, locale)}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {canEdit && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outlinePrimary"
                      className="h-6 px-2 text-[10.5px]"
                      onClick={() => openCreateModal(selectedDate)}
                    >
                      <Plus className="h-3 w-3" /> {t("planner.addHereBtn")}
                    </Button>
                  )}
                  <RoundIconButton
                    size="sm"
                    className="h-6 w-6"
                    title={t("planner.showWholeMonth")}
                    onClick={() => setSelectedDate(null)}
                  >
                    <X className="h-3 w-3" />
                  </RoundIconButton>
                </div>
              </div>
            )}

            {/* Standard Composite Search + Attached Type Filter (Hymnal style) */}
            <div className="px-3.5 py-2.5 border-b border-border/50 shrink-0">
              <div className="flex items-center rounded-full border border-input bg-background/80 focus-within:ring-2 focus-within:ring-ring/40 focus-within:border-primary/50 transition-all overflow-hidden">
                <div className="relative flex-1 min-w-0 flex items-center">
                  <Search className="h-3.5 w-3.5 text-muted-foreground ml-3 shrink-0 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    data-global-search="true"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setEventPage(1);
                    }}
                    onKeyDown={handleSearchToListKeyDown}
                    placeholder={t("planner.searchPlaceholder")}
                    className="h-8 w-full min-w-0 bg-transparent pl-2 pr-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setEventPage(1);
                      }}
                      aria-label={t("hymnalExtra.clearBtn")}
                      className="mr-1 h-5 w-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent shrink-0"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : (
                    <div className="pr-1.5 shrink-0 hidden sm:flex items-center">
                      <ShortcutKbd combo={focusSearchShortcut} />
                    </div>
                  )}
                </div>
                <span className="h-4 w-px bg-border/80 shrink-0" aria-hidden="true" />
                <Select
                  value={typeFilter}
                  onValueChange={(val) => {
                    setTypeFilter(val);
                    setEventPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label={t("planner.typeLabel")}
                    className="h-8 w-auto min-w-[96px] max-w-[132px] shrink-0 rounded-none border-0 bg-transparent shadow-none focus:ring-0 focus:ring-offset-0 px-2.5 text-[11px] font-medium text-muted-foreground hover:text-foreground gap-1.5"
                  >
                    <SlidersHorizontal className="h-3 w-3 shrink-0 opacity-75" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="all" className="text-xs">
                      {t("planner.allTypes")}
                    </SelectItem>
                    {EVENT_TYPES.map((et) => (
                      <SelectItem key={et} value={et} className="text-xs">
                        {eventTypeLabel(et)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Events list */}
            <div ref={eventsListRef} className="flex-1 min-h-[160px] p-2 space-y-1">
              {paginatedEvents.length === 0 ? (
                <div className="h-full flex items-center justify-center p-4">
                  <EmptyState
                    compact
                    icon={
                      hasSearchOrFilter ? (
                        <SearchX className="h-5 w-5" />
                      ) : (
                        <CalendarDays className="h-5 w-5" />
                      )
                    }
                    title={
                      hasSearchOrFilter
                        ? t("planner.noMatchesTitle")
                        : showTrash
                          ? t("planner.emptyTrashTitle")
                          : selectedDate
                            ? t("planner.emptyDayTitle")
                            : t("planner.emptyMonthTitle")
                    }
                    description={
                      hasSearchOrFilter
                        ? t("planner.noMatchesDesc")
                        : showTrash
                          ? t("planner.emptyTrashDesc")
                          : selectedDate
                            ? t("planner.emptyDayDesc")
                            : t("planner.emptyMonthDesc")
                    }
                    action={
                      hasSearchOrFilter ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setSearchQuery("");
                            setTypeFilter("all");
                            setEventPage(1);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> {t("hymnalExtra.clearFiltersBtn")}
                        </Button>
                      ) : canEdit && !showTrash ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 text-[11px]"
                          onClick={() => openCreateModal(selectedDate)}
                        >
                          <Plus className="h-3.5 w-3.5" /> {t("planner.newEventBtn")}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                paginatedEvents.map((ev) => {
                  const active = ev.uuid === selectedEventUuid;
                  const peopleCount =
                    new Set(ev.blocks.flatMap((b) => b.people.map((p) => p.uuid))).size +
                    new Set(
                      ev.blocks.flatMap((b) =>
                        (b.externalPeople ?? []).map((n) => n.trim().toLowerCase())
                      )
                    ).size;
                  return (
                    <div
                      key={ev.uuid}
                      data-planner-item="true"
                      role="button"
                      tabIndex={0}
                      aria-selected={active}
                      onClick={() => setSelectedEventUuid(ev.uuid)}
                      onKeyDown={(e) =>
                        handleEventItemKeyDown(e, () => setSelectedEventUuid(ev.uuid))
                      }
                      className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all border space-y-1 ${
                        active
                          ? "bg-primary/15 border-primary/35 shadow-sm"
                          : "border-transparent hover:bg-accent/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{ev.title}</span>
                        <span
                          className={`inline-flex items-center rounded-full px-1.5 py-0 text-[9.5px] font-semibold border shrink-0 ${getEventTypeBadgeClass(
                            ev.eventType
                          )}`}
                        >
                          {eventTypeLabel(ev.eventType)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-2.5 w-2.5 shrink-0" />
                          {ev.eventDate
                            ? formatIsoDateLabel(ev.eventDate, locale)
                            : t("planner.noDate")}
                        </span>
                        {ev.startTime && (
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Clock className="h-2.5 w-2.5 shrink-0" />
                            {ev.startTime}
                          </span>
                        )}
                        {peopleCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Users className="h-2.5 w-2.5 shrink-0" />
                            {peopleCount}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            </div>

            <div className="shrink-0 border-t border-border/60">
              <TablePagination
                totalItems={visibleEvents.length}
                page={eventPage}
                pageSize={eventPageSize}
                onPageChange={setEventPage}
                compact
              />
            </div>
          </Card>

          {/* RIGHT ISLAND: Event Detail */}
          <Card className="lg:h-full min-h-[420px] lg:min-h-0 min-w-0 flex flex-col overflow-hidden">
            {!selectedEvent ? (
              <div className="h-full flex items-center justify-center p-6">
                <EmptyState
                  icon={<CalendarDays className="h-6 w-6" />}
                  title={t("planner.noSelectionTitle")}
                  description={t("planner.noSelectionDesc")}
                  action={
                    canEdit && !showTrash ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        onClick={() => openCreateModal(selectedDate)}
                      >
                        <Plus className="h-4 w-4" /> {t("planner.newEventBtn")}
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <>
                <CardHeader className="h-[56px] py-0 border-b border-border/60 gap-4">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="h-7 w-7 rounded-lg bg-primary/12 text-primary flex items-center justify-center shrink-0">
                      <CalendarDays className="h-4 w-4" />
                    </div>
                    <CardTitle className="truncate">{selectedEvent.title}</CardTitle>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border shrink-0 ${getEventTypeBadgeClass(
                        selectedEvent.eventType
                      )}`}
                    >
                      {eventTypeLabel(selectedEvent.eventType)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Export / Share / Service Activity group */}
                    <div className="flex items-center gap-1.5">
                      {selectedEvent.eventType === "culto" && (
                        <RoundIconButton
                          size="sm"
                          title={t("planner.emittedActivityBtn")}
                          aria-label={t("planner.emittedActivityBtn")}
                          onClick={() => void handleOpenEmittedActivity(selectedEvent)}
                        >
                          <Radio className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      )}
                      <RoundIconButton
                        size="sm"
                        title={t("planner.printProgramBtn")}
                        aria-label={t("planner.printProgramBtn")}
                        onClick={() => handlePrintProgram(selectedEvent)}
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        title={t("planner.exportProgramPdfBtn")}
                        aria-label={t("planner.exportProgramPdfBtn")}
                        onClick={() => void handleExportProgramPdf(selectedEvent)}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        title={t("planner.copySummaryBtn")}
                        aria-label={t("planner.copySummaryBtn")}
                        onClick={() => void handleCopySummary(selectedEvent)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    </div>

                    {canEdit && !showTrash && (
                      <>
                        <span className="h-4 w-px bg-border/70 shrink-0" aria-hidden="true" />
                        {/* Edit / Manage group */}
                        <div className="flex items-center gap-1.5">
                          <RoundIconButton
                            size="sm"
                            title={t("planner.duplicateBtn")}
                            aria-label={t("planner.duplicateBtn")}
                            onClick={() => openEditModal(selectedEvent, true)}
                          >
                            <CopyPlus className="h-3.5 w-3.5" />
                          </RoundIconButton>
                          <RoundIconButton
                            size="sm"
                            active
                            tone="primary"
                            title={t("common.edit")}
                            aria-label={t("common.edit")}
                            onClick={() => openEditModal(selectedEvent, false)}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </RoundIconButton>
                          <RoundIconButton
                            size="sm"
                            tone="destructive"
                            className="text-destructive hover:bg-destructive/15"
                            title={t("common.delete")}
                            aria-label={t("common.delete")}
                            onClick={() => void handleDelete(selectedEvent)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </div>
                      </>
                    )}
                    {canEdit && showTrash && (
                      <>
                        <span className="h-4 w-px bg-border/70 shrink-0" aria-hidden="true" />
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          onClick={() => void handleRestore(selectedEvent)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> {t("planner.restoreBtn")}
                        </Button>
                      </>
                    )}

                    <span className="h-4 w-px bg-border/70 shrink-0" aria-hidden="true" />
                    <RoundIconButton
                      size="sm"
                      title={t("common.close")}
                      aria-label={t("common.close")}
                      onClick={() => setSelectedEventUuid(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </div>
                </CardHeader>

                <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5 bg-gradient-to-b from-muted/15 via-transparent to-transparent">
                  {/* Hero Event Summary Banner */}
                  {(() => {
                    const tile = getCalendarTileParts(selectedEvent.eventDate, locale);
                    const relativeTime = formatRelativeEventTime(
                      selectedEvent.eventDate,
                      selectedEvent.startTime,
                      locale
                    );
                    const totalPeople =
                      new Set(selectedEvent.blocks.flatMap((b) => b.people.map((p) => p.uuid)))
                        .size +
                      new Set(
                        selectedEvent.blocks.flatMap((b) =>
                          (b.externalPeople ?? []).map((n) => n.trim().toLowerCase())
                        )
                      ).size;
                    return (
                      <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-primary/12 via-card to-background shadow-sm">
                        <div
                          className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-primary/10 blur-2xl"
                          aria-hidden="true"
                        />
                        <div className="relative p-4 sm:p-5 flex flex-wrap items-center gap-4">
                          {tile ? (
                            <div className="w-16 rounded-2xl border border-primary/30 bg-background/95 shadow-sm overflow-hidden flex flex-col items-center shrink-0">
                              <div className="w-full bg-primary/15 py-1 text-center text-[9.5px] font-bold uppercase tracking-wider text-primary leading-none">
                                {tile.month}
                              </div>
                              <div className="py-1.5 flex flex-col items-center">
                                <span className="text-2xl font-extrabold tabular-nums leading-none">
                                  {tile.day}
                                </span>
                                <span className="text-[9.5px] text-muted-foreground capitalize mt-0.5 leading-none">
                                  {tile.weekday}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="h-16 w-16 rounded-2xl border border-border/70 bg-muted/40 text-muted-foreground flex items-center justify-center shrink-0">
                              <CalendarDays className="h-7 w-7" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="text-lg font-extrabold tracking-tight leading-snug">
                                {selectedEvent.title}
                              </h2>
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border shrink-0 ${getEventTypeBadgeClass(
                                  selectedEvent.eventType
                                )}`}
                              >
                                {eventTypeLabel(selectedEvent.eventType)}
                              </span>
                              {relativeTime && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border shrink-0 capitalize ${
                                    relativeTime.isPast
                                      ? "bg-muted/70 text-muted-foreground border-border/80"
                                      : relativeTime.isToday
                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                        : "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30"
                                  }`}
                                >
                                  <Clock className="h-3 w-3 shrink-0" />
                                  <span>{relativeTime.label}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/85 border border-border/70 px-2.5 py-1 shadow-2xs">
                                <Calendar className="h-3 w-3 text-primary shrink-0" />
                                <span className="font-medium text-foreground/90">
                                  {selectedEvent.eventDate
                                    ? formatIsoDateLabel(selectedEvent.eventDate, locale)
                                    : t("planner.noDate")}
                                </span>
                              </span>
                              {selectedEvent.startTime && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/85 border border-border/70 px-2.5 py-1 tabular-nums font-semibold text-foreground shadow-2xs">
                                  <Clock className="h-3 w-3 text-primary shrink-0" />
                                  <span>
                                    {selectedEvent.startTime}
                                    {selectedEvent.endTime ? ` – ${selectedEvent.endTime}` : ""}
                                  </span>
                                </span>
                              )}
                              {selectedEvent.spaceName && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/85 border border-border/70 px-2.5 py-1 font-medium text-foreground shadow-2xs">
                                  <DoorOpen className="h-3 w-3 text-primary shrink-0" />
                                  <span>{selectedEvent.spaceName}</span>
                                </span>
                              )}
                              {selectedEvent.address && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/85 border border-border/70 px-2.5 py-1 shadow-2xs">
                                  <MapPin className="h-3 w-3 text-primary shrink-0" />
                                  <span>{selectedEvent.address}</span>
                                </span>
                              )}
                              {totalPeople > 0 && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 border border-primary/25 text-primary px-2.5 py-1 font-semibold tabular-nums">
                                  <Users className="h-3 w-3 shrink-0" />
                                  <span>{totalPeople}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </section>
                    );
                  })()}

                  {/* Coordinator + Linked Setlist */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-2xl border border-border/70 bg-card/80 shadow-2xs hover:border-border transition-colors p-4 flex items-center gap-3.5">
                      {selectedEvent.coordinator ? (
                        <div className="h-10 w-10 rounded-full bg-primary/15 text-primary border border-primary/30 flex items-center justify-center text-xs font-bold shrink-0">
                          {getPersonInitials(formatPersonShort(selectedEvent.coordinator, refLabel))}
                        </div>
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-muted text-muted-foreground border border-border/70 flex items-center justify-center shrink-0">
                          <UserCheck className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          {t("planner.coordinatorLabel")}
                        </div>
                        <div className="text-xs font-bold truncate mt-0.5">
                          {selectedEvent.coordinator ? (
                            formatPersonShort(selectedEvent.coordinator, refLabel)
                          ) : (
                            <span className="text-muted-foreground font-normal italic">
                              {t("planner.unassigned")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-border/70 bg-card/80 shadow-2xs hover:border-border transition-colors p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/25 flex items-center justify-center shrink-0">
                          <ListMusic className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {t("planner.linkedSetlistLabel")}
                          </div>
                          <div className="text-xs font-bold truncate mt-0.5">
                            {selectedEvent.setlistName ? (
                              selectedEvent.setlistName
                            ) : (
                              <span className="text-muted-foreground font-normal italic">
                                {t("planner.noLinkedSetlist")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {selectedEvent.setlistUuid && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 px-2.5 text-[11px] shrink-0"
                          onClick={() => {
                            setSelectedSetlistUuid(selectedEvent.setlistUuid!);
                            setActiveTab("setlists");
                          }}
                        >
                          <ExternalLink className="h-3 w-3" /> {t("planner.openSetlistBtn")}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Room / Space overlap conflict warning */}
                  {selectedEventSpaceConflicts.length > 0 && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-amber-700 dark:text-amber-300">
                          {t("planner.spaceConflictTitle")}
                        </div>
                        <div className="text-[11px] text-amber-700/85 dark:text-amber-200/80 mt-0.5">
                          {t("planner.spaceConflictDesc", {
                            space: selectedEvent.spaceName || "",
                            event: selectedEventSpaceConflicts[0].title,
                            time:
                              formatTimeRange(
                                selectedEventSpaceConflicts[0].startTime,
                                selectedEventSpaceConflicts[0].endTime,
                                "–"
                              ) ?? t("planner.noDate"),
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Duplicate-person conflict warning */}
                  {selectedEventDuplicatePeople.length > 0 && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-amber-700 dark:text-amber-300">
                          {t("planner.conflictWarningTitle")}
                        </div>
                        <div className="text-[11px] text-amber-700/85 dark:text-amber-200/80 mt-0.5">
                          {t("planner.conflictWarningDesc", {
                            names: selectedEventDuplicatePeople.join(", "),
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Team / Role Blocks */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-primary shrink-0" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          {t("planner.teamHeading")}
                        </h3>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground tabular-nums">
                          {selectedEvent.blocks.length}
                        </span>
                      </div>
                    </div>

                    {selectedEvent.blocks.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-border/80 bg-muted/10 p-6 text-center text-xs text-muted-foreground">
                        {t("planner.noBlocksHint")}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {selectedEvent.blocks.map((block) => {
                          const assignedCount =
                            block.people.length + (block.externalPeople?.length ?? 0);
                          return (
                            <div
                              key={block.uuid}
                              className="rounded-2xl border border-border/70 bg-card/80 shadow-2xs hover:border-primary/40 hover:shadow-sm transition-all p-4 flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="h-8 w-8 rounded-xl bg-background/80 border border-border/60 flex items-center justify-center shrink-0">
                                      {renderRoleIcon(block.roleType)}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-bold truncate">
                                          {roleTypeLabel(block.roleType)}
                                        </span>
                                        {block.label && (
                                          <Badge
                                            variant="secondary"
                                            className="text-[10px] px-1.5 py-0"
                                          >
                                            {block.label}
                                          </Badge>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  {assignedCount > 0 && (
                                    <span className="rounded-full bg-background/80 border border-border/60 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground tabular-nums shrink-0">
                                      {assignedCount}
                                    </span>
                                  )}
                                </div>

                                {assignedCount === 0 ? (
                                  <div className="text-[11px] text-muted-foreground italic pl-0.5">
                                    {t("planner.unassigned")}
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {block.people.map((p) => {
                                      const full = formatPersonShort(p, refLabel);
                                      return (
                                        <span
                                          key={p.uuid}
                                          className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/75 pl-1 pr-2.5 py-0.5 text-[11px] font-medium"
                                        >
                                          <span className="h-5 w-5 rounded-full bg-primary/15 text-primary text-[9px] font-bold flex items-center justify-center shrink-0">
                                            {getPersonInitials(full)}
                                          </span>
                                          <span>{full}</span>
                                        </span>
                                      );
                                    })}
                                    {(block.externalPeople ?? []).map((ext, extIdx) => (
                                      <span
                                        key={`ext-${extIdx}`}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-primary/5 pl-1 pr-2.5 py-0.5 text-[11px] font-medium text-foreground"
                                      >
                                        <span className="h-5 w-5 rounded-full bg-muted text-muted-foreground text-[9px] font-bold flex items-center justify-center shrink-0">
                                          {getPersonInitials(ext)}
                                        </span>
                                        <span>{ext}</span>
                                        <span className="text-[9.5px] text-muted-foreground">
                                          ({t("planner.externalBadge")})
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {block.notes && (
                                <p className="text-[11px] text-muted-foreground rounded-xl bg-muted/35 border border-border/50 px-3 py-2 leading-snug">
                                  {block.notes}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Observations */}
                  {selectedEvent.notes && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          {t("planner.notesLabel")}
                        </h3>
                      </div>
                      <div className="rounded-2xl border border-border/70 bg-card/80 shadow-2xs p-4 text-xs leading-relaxed whitespace-pre-wrap">
                        {selectedEvent.notes}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </Card>
        </div>

        {/* Create / Edit Event Modal (Horizontal 2-column layout) */}
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-5xl w-[94vw] max-h-[88vh] flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle>
                {editingUuid ? t("planner.editModalTitle") : t("planner.createModalTitle")}
              </DialogTitle>
              <DialogDescription>{t("planner.modalDesc")}</DialogDescription>
            </DialogHeader>

            <form
              onSubmit={handleSave}
              className="flex-1 min-h-0 flex flex-col overflow-hidden gap-4"
            >
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.18fr)] gap-5 overflow-y-auto lg:overflow-hidden">
                {/* LEFT COLUMN: Event metadata & observations */}
                <div className="lg:overflow-y-auto lg:pr-2 space-y-3.5">
                  {!editingUuid && activeChurchSchedules.length > 0 && (
                    <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-1.5">
                      <Label className="text-[11px] font-semibold flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        <span>{t("planner.loadFromScheduleLabel")}</span>
                      </Label>
                      <Select
                        value=""
                        onValueChange={(schedUuid) => {
                          const picked = activeChurchSchedules.find((s) => s.uuid === schedUuid);
                          if (!picked) return;
                          setDraftTitle(picked.title);
                          setDraftType(picked.eventType || "culto");
                          setDraftStartTime(picked.startTime || "");
                          setDraftEndTime(picked.endTime || "");
                          if (picked.spaceUuid) {
                            setDraftSpaceUuid(picked.spaceUuid);
                          }
                          if (picked.location) setDraftAddress(picked.location);
                          if (picked.description && !draftNotes.trim()) {
                            setDraftNotes(picked.description);
                          }
                        }}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder={t("planner.loadFromSchedulePlaceholder")} />
                        </SelectTrigger>
                        <SelectContent>
                          {activeChurchSchedules.map((sc) => (
                            <SelectItem key={sc.uuid} value={sc.uuid} className="text-xs">
                              {dayShortNames[sc.dayOfWeek]} · {sc.startTime}
                              {sc.endTime ? `-${sc.endTime}` : ""} — {sc.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_155px] gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="planner-title">{t("planner.titleLabel")}</Label>
                      <Input
                        id="planner-title"
                        maxLength={120}
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder={t("planner.titlePlaceholder")}
                        required
                        autoFocus
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("planner.typeLabel")}</Label>
                      <Select value={draftType} onValueChange={setDraftType}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {EVENT_TYPES.map((et) => (
                            <SelectItem key={et} value={et} className="text-xs">
                              {eventTypeLabel(et)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="planner-date">{t("planner.dateLabel")}</Label>
                      <Input
                        id="planner-date"
                        type="date"
                        value={draftDate}
                        onChange={(e) => setDraftDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="planner-start">{t("planner.startTimeLabel")}</Label>
                      <Input
                        id="planner-start"
                        type="time"
                        value={draftStartTime}
                        onChange={(e) => setDraftStartTime(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="planner-end">{t("planner.endTimeLabel")}</Label>
                      <Input
                        id="planner-end"
                        type="time"
                        value={draftEndTime}
                        onChange={(e) => setDraftEndTime(e.target.value)}
                      />
                    </div>
                  </div>

                  {churchSpaces.some((sp) => sp.active || sp.uuid === draftSpaceUuid) && (
                    <div className="space-y-1.5">
                      <Label htmlFor="planner-space">{t("planner.spaceLabel")}</Label>
                      <Select value={draftSpaceUuid} onValueChange={setDraftSpaceUuid}>
                        <SelectTrigger id="planner-space" className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs">
                            {t("planner.spaceExternalOption")}
                          </SelectItem>
                          {churchSpaces
                            .filter((sp) => sp.active || sp.uuid === draftSpaceUuid)
                            .map((sp) => (
                              <SelectItem key={sp.uuid} value={sp.uuid} className="text-xs">
                                {sp.name}
                                {sp.locationNote ? ` — ${sp.locationNote}` : ""}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="planner-address">{t("planner.addressLabel")}</Label>
                    <Input
                      id="planner-address"
                      leftIcon={<MapPin className="h-3.5 w-3.5" />}
                      maxLength={200}
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      placeholder={t("planner.addressPlaceholder")}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>{t("planner.coordinatorLabel")}</Label>
                      <Select value={draftCoordinatorUuid} onValueChange={setDraftCoordinatorUuid}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs">
                            {t("planner.unassigned")}
                          </SelectItem>
                          {people.map((p) => (
                            <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                              {refLabel(p.reference)} {formatPersonDisplay(p)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>{t("planner.linkedSetlistLabel")}</Label>
                      <Select value={draftSetlistUuid} onValueChange={setDraftSetlistUuid}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs">
                            {t("planner.noLinkedSetlist")}
                          </SelectItem>
                          {setlists.map((sl) => (
                            <SelectItem key={sl.uuid} value={sl.uuid} className="text-xs">
                              {sl.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="planner-notes">{t("planner.notesLabel")}</Label>
                    <Textarea
                      id="planner-notes"
                      rows={4}
                      maxLength={1000}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder={t("planner.notesPlaceholder")}
                    />
                  </div>
                </div>

                {/* RIGHT COLUMN: Team & Responsibilities (independently scrollable) */}
                <div className="flex flex-col min-h-[280px] lg:min-h-0 lg:overflow-hidden rounded-2xl border border-border/70 bg-muted/15 p-3.5 gap-3">
                  <div className="flex items-center justify-between gap-2 shrink-0 pb-2 border-b border-border/60">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-primary shrink-0" />
                        <Label className="text-xs font-bold truncate">
                          {t("planner.teamHeading")}
                        </Label>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground tabular-nums shrink-0">
                          {draftBlocks.length}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {t("planner.teamEditorHint")}
                      </p>
                    </div>
                    <RoundIconButton
                      type="button"
                      size="sm"
                      active
                      tone="primary"
                      title={t("planner.addBlockBtn")}
                      aria-label={t("planner.addBlockBtn")}
                      onClick={() =>
                        setDraftBlocks((prev) => [
                          ...prev,
                          {
                            tempId: `blk-${Date.now()}-${prev.length}`,
                            roleType: "predicacion",
                            label: "",
                            notes: "",
                            personUuids: [],
                            externalPeople: [],
                            externalDraft: "",
                          },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
                    {draftBlocks.length === 0 ? (
                      <div className="h-full min-h-[180px] rounded-xl border border-dashed border-border/70 bg-background/40 flex flex-col items-center justify-center p-5 text-center gap-2">
                        <Users className="h-5 w-5 text-muted-foreground/70" />
                        <p className="text-xs text-muted-foreground max-w-xs">
                          {t("planner.noBlocksHint")}
                        </p>
                      </div>
                    ) : (
                      draftBlocks.map((block, idx) => (
                        <div
                          key={block.tempId}
                          className="rounded-xl border border-border/70 bg-card/90 shadow-2xs p-3 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr_auto] gap-2 items-center">
                            <Select
                              value={block.roleType}
                              onValueChange={(val) =>
                                setDraftBlocks((prev) =>
                                  prev.map((b, i) => (i === idx ? { ...b, roleType: val } : b))
                                )
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ROLE_TYPES.map((rt) => (
                                  <SelectItem key={rt} value={rt} className="text-xs">
                                    {roleTypeLabel(rt)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            <Input
                              maxLength={60}
                              value={block.label}
                              onChange={(e) =>
                                setDraftBlocks((prev) =>
                                  prev.map((b, i) =>
                                    i === idx ? { ...b, label: e.target.value } : b
                                  )
                                )
                              }
                              placeholder={t("planner.blockLabelPlaceholder")}
                            />

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                disabled={idx === 0}
                                onClick={() =>
                                  setDraftBlocks((prev) => {
                                    const next = [...prev];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    return next;
                                  })
                                }
                                aria-label="↑"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                disabled={idx === draftBlocks.length - 1}
                                onClick={() =>
                                  setDraftBlocks((prev) => {
                                    const next = [...prev];
                                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                    return next;
                                  })
                                }
                                aria-label="↓"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() =>
                                  setDraftBlocks((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={t("common.delete")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          {/* Assigned people chips + Select registered + Free-text external */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="text-[10.5px] font-medium text-muted-foreground">
                                {t("planner.assignedPeopleLabel")}
                              </div>
                              {activeChurchMinistries.length > 0 && (
                                <Select
                                  value=""
                                  onValueChange={(minUuid) => {
                                    const picked = activeChurchMinistries.find(
                                      (m) => m.uuid === minUuid
                                    );
                                    if (!picked) return;
                                    const teamIds = [
                                      ...picked.leaders.map((p) => p.uuid),
                                      ...picked.members.map((p) => p.uuid),
                                    ];
                                    setDraftBlocks((prev) =>
                                      prev.map((b, i) => {
                                        if (i !== idx) return b;
                                        const merged = Array.from(
                                          new Set([...b.personUuids, ...teamIds])
                                        );
                                        return { ...b, personUuids: merged };
                                      })
                                    );
                                  }}
                                >
                                  <SelectTrigger className="h-7 w-auto min-w-[170px] max-w-[225px] text-[11px]">
                                    <SelectValue
                                      placeholder={t("planner.loadFromMinistryPlaceholder")}
                                    />
                                  </SelectTrigger>
                                  <SelectContent align="end">
                                    {activeChurchMinistries.map((m) => (
                                      <SelectItem key={m.uuid} value={m.uuid} className="text-xs">
                                        {m.name} ({m.leaders.length + m.members.length})
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            </div>

                            {(block.personUuids.length > 0 || block.externalPeople.length > 0) && (
                              <div className="flex flex-wrap gap-1.5">
                                {block.personUuids.map((pid) => {
                                  const person = people.find((p) => p.uuid === pid);
                                  if (!person) return null;
                                  return (
                                    <span
                                      key={pid}
                                      className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full text-[11px] font-medium bg-primary/15 text-primary border border-primary/30"
                                    >
                                      <span>
                                        {refLabel(person.reference)} {formatPersonDisplay(person)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDraftBlocks((prev) =>
                                            prev.map((b, i) =>
                                              i === idx
                                                ? {
                                                    ...b,
                                                    personUuids: b.personUuids.filter(
                                                      (id) => id !== pid
                                                    ),
                                                  }
                                                : b
                                            )
                                          )
                                        }
                                        className="rounded-full p-0.5 hover:bg-primary/20 transition-colors"
                                        aria-label={t("common.delete")}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </span>
                                  );
                                })}

                                {block.externalPeople.map((extName, extIdx) => (
                                  <span
                                    key={`ext-${extIdx}`}
                                    className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full text-[11px] font-medium bg-muted/60 text-foreground border border-dashed border-border"
                                  >
                                    <span>{extName}</span>
                                    <span className="text-[9.5px] text-muted-foreground">
                                      ({t("planner.externalBadge")})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftBlocks((prev) =>
                                          prev.map((b, i) =>
                                            i === idx
                                              ? {
                                                  ...b,
                                                  externalPeople: b.externalPeople.filter(
                                                    (_, ei) => ei !== extIdx
                                                  ),
                                                }
                                              : b
                                          )
                                        )
                                      }
                                      className="rounded-full p-0.5 hover:bg-accent transition-colors"
                                      aria-label={t("common.delete")}
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {(() => {
                                const availablePeople = people.filter(
                                  (p) => !block.personUuids.includes(p.uuid)
                                );
                                return (
                                  <Select
                                    value=""
                                    disabled={availablePeople.length === 0}
                                    onValueChange={(val) => {
                                      if (!val) return;
                                      setDraftBlocks((prev) =>
                                        prev.map((b, i) =>
                                          i === idx && !b.personUuids.includes(val)
                                            ? { ...b, personUuids: [...b.personUuids, val] }
                                            : b
                                        )
                                      );
                                    }}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue
                                        placeholder={
                                          people.length === 0
                                            ? t("planner.noPeopleAvailable")
                                            : availablePeople.length === 0
                                              ? t("planner.allPeopleAdded")
                                              : t("planner.selectPersonPlaceholder")
                                        }
                                      />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {availablePeople.map((p) => (
                                        <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                                          {refLabel(p.reference)} {formatPersonDisplay(p)}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                );
                              })()}

                              <div className="flex items-center gap-1.5">
                                <Input
                                  maxLength={120}
                                  value={block.externalDraft}
                                  onChange={(e) =>
                                    setDraftBlocks((prev) =>
                                      prev.map((b, i) =>
                                        i === idx ? { ...b, externalDraft: e.target.value } : b
                                      )
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const trimmed = block.externalDraft.trim();
                                      if (!trimmed) return;
                                      setDraftBlocks((prev) =>
                                        prev.map((b, i) => {
                                          if (i !== idx) return b;
                                          const exists = b.externalPeople.some(
                                            (n) => n.toLowerCase() === trimmed.toLowerCase()
                                          );
                                          return {
                                            ...b,
                                            externalPeople: exists
                                              ? b.externalPeople
                                              : [...b.externalPeople, trimmed],
                                            externalDraft: "",
                                          };
                                        })
                                      );
                                    }
                                  }}
                                  placeholder={t("planner.externalPersonPlaceholder")}
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2.5 shrink-0"
                                  disabled={!block.externalDraft.trim()}
                                  onClick={() => {
                                    const trimmed = block.externalDraft.trim();
                                    if (!trimmed) return;
                                    setDraftBlocks((prev) =>
                                      prev.map((b, i) => {
                                        if (i !== idx) return b;
                                        const exists = b.externalPeople.some(
                                          (n) => n.toLowerCase() === trimmed.toLowerCase()
                                        );
                                        return {
                                          ...b,
                                          externalPeople: exists
                                            ? b.externalPeople
                                            : [...b.externalPeople, trimmed],
                                          externalDraft: "",
                                        };
                                      })
                                    );
                                  }}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {t("planner.addExternalPersonBtn")}
                                </Button>
                              </div>
                            </div>
                          </div>

                          <Input
                            maxLength={200}
                            value={block.notes}
                            onChange={(e) =>
                              setDraftBlocks((prev) =>
                                prev.map((b, i) =>
                                  i === idx ? { ...b, notes: e.target.value } : b
                                )
                              )
                            }
                            placeholder={t("planner.blockNotesPlaceholder")}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <DialogFooter className="shrink-0 pt-3 border-t border-border/60">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={saving || !draftTitle.trim()}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? t("common.saving") : t("common.save")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Service Emitted Activity Modal (songs, verses, and alerts projected during this service) */}
        <Dialog open={emittedModalOpen} onOpenChange={setEmittedModalOpen}>
          <DialogContent className="max-w-3xl w-[92vw] max-h-[84vh] flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-primary shrink-0" />
                <span>{t("planner.emittedActivityTitle")}</span>
              </DialogTitle>
              <DialogDescription>
                {selectedEvent ? (
                  <>
                    {selectedEvent.title}
                    {selectedEvent.eventDate
                      ? ` · ${formatIsoDateLabel(selectedEvent.eventDate, locale)}`
                      : ""}
                    {emittedData
                      ? emittedData.windowApplied && emittedData.startTime
                        ? ` · ${t("planner.emittedActivityWindowNote", {
                            start: emittedData.startTime,
                            end: emittedData.endTime || "+2h30m",
                          })}`
                        : ` · ${t("planner.emittedActivityFullDayNote", {
                            date: formatIsoDateLabel(emittedData.eventDate, locale),
                          })}`
                      : ""}
                  </>
                ) : (
                  t("planner.emittedActivityDesc")
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              {!selectedEvent?.eventDate ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  {t("planner.emittedActivityNoDate")}
                </div>
              ) : emittedLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>{t("common.loading")}</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 py-1">
                  {/* Songs */}
                  <div className="rounded-xl border border-border/70 bg-muted/15 p-3 space-y-2 flex flex-col">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/60">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Music className="h-3.5 w-3.5 text-primary shrink-0" />
                        {t("planner.emittedSongsHeading")}
                      </span>
                      <Badge variant="secondary" className="tabular-nums text-[10px]">
                        {emittedData?.songs.length ?? 0}
                      </Badge>
                    </div>
                    {(emittedData?.songs.length ?? 0) === 0 ? (
                      <p className="text-[11px] text-muted-foreground italic py-3 text-center">
                        {t("planner.emittedEmpty")}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                        {emittedData!.songs.map((item, idx) => {
                          const timeStr = new Date(item.emittedAt).toLocaleTimeString(
                            toIntlLocale(locale),
                            { hour: "2-digit", minute: "2-digit" }
                          );
                          return (
                            <div
                              key={`s-${idx}`}
                              className="rounded-lg bg-card/90 border border-border/60 px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="text-[11px] font-medium truncate" title={item.label}>
                                {item.label}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
                                {item.count > 1 ? `×${item.count} · ` : ""}
                                {timeStr}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Verses */}
                  <div className="rounded-xl border border-border/70 bg-muted/15 p-3 space-y-2 flex flex-col">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/60">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                        {t("planner.emittedVersesHeading")}
                      </span>
                      <Badge variant="secondary" className="tabular-nums text-[10px]">
                        {emittedData?.verses.length ?? 0}
                      </Badge>
                    </div>
                    {(emittedData?.verses.length ?? 0) === 0 ? (
                      <p className="text-[11px] text-muted-foreground italic py-3 text-center">
                        {t("planner.emittedEmpty")}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                        {emittedData!.verses.map((item, idx) => {
                          const timeStr = new Date(item.emittedAt).toLocaleTimeString(
                            toIntlLocale(locale),
                            { hour: "2-digit", minute: "2-digit" }
                          );
                          return (
                            <div
                              key={`v-${idx}`}
                              className="rounded-lg bg-card/90 border border-border/60 px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="text-[11px] font-medium truncate" title={item.label}>
                                {item.label}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
                                {item.count > 1 ? `×${item.count} · ` : ""}
                                {timeStr}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Alerts */}
                  <div className="rounded-xl border border-border/70 bg-muted/15 p-3 space-y-2 flex flex-col">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/60">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Bell className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        {t("planner.emittedAlertsHeading")}
                      </span>
                      <Badge variant="secondary" className="tabular-nums text-[10px]">
                        {emittedData?.alerts.length ?? 0}
                      </Badge>
                    </div>
                    {(emittedData?.alerts.length ?? 0) === 0 ? (
                      <p className="text-[11px] text-muted-foreground italic py-3 text-center">
                        {t("planner.emittedEmpty")}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                        {emittedData!.alerts.map((item, idx) => {
                          const timeStr = new Date(item.emittedAt).toLocaleTimeString(
                            toIntlLocale(locale),
                            { hour: "2-digit", minute: "2-digit" }
                          );
                          return (
                            <div
                              key={`a-${idx}`}
                              className="rounded-lg bg-card/90 border border-border/60 px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="text-[11px] font-medium truncate" title={item.label}>
                                {item.label}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
                                {item.count > 1 ? `×${item.count} · ` : ""}
                                {timeStr}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="shrink-0 pt-2 border-t border-border/60">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEmittedModalOpen(false)}
              >
                {t("common.close")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageContainer>
    </div>
  );
};
