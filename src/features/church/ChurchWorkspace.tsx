import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarClock,
  Church,
  Clock,
  Copy,
  DoorOpen,
  FileDown,
  FileText,
  Globe,
  Hash,
  History,
  Image as ImageIcon,
  ImageDown,
  KeyRound,
  MapPin,
  MoreVertical,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { formatPersonFullName, normalizeSearchText } from "@/lib/utils";
import { toIntlLocale, useT } from "@/i18n";
import {
  POSTER_PRESETS,
  exportSchedulePosterPdfBytes,
  exportSchedulePosterPngBytes,
  printSchedulePoster,
  type PosterBackgroundFit,
  type PosterPaperSize,
  type SchedulePosterOptions,
} from "@/lib/schedulePosterPdf";
import { useHeaderActionsCollapse } from "@/lib/useHeaderActionsCollapse";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { PageContainer } from "@/components/ui/page-container";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { PeopleSectionPanel } from "@/features/settings/PeopleSectionPanel";
import { UsersSectionPanel } from "@/features/settings/UsersSectionPanel";
import { MissionsTabPanel } from "@/features/church/MissionsTabPanel";
import { SpacesTabPanel } from "@/features/church/SpacesTabPanel";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Badge, Textarea } from "@/components/ui/primitives";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import { EmptyState } from "@/components/ui/empty-state";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type {
  ChurchMinistry,
  ChurchMinistryKind,
  ChurchMinistryScope,
  ChurchSchedule,
  ChurchSpace,
  MinistryPersonRef,
  MinistryScheduleSlot,
  MinistryScheduleSlotInput,
  MissionDonation,
  Person,
  PlannerEventType,
  User,
} from "@/types/models";

type ChurchTab =
  | "general"
  | "schedules"
  | "ministries"
  | "spaces"
  | "missions"
  | "people"
  | "users"
  | "security";

const MAX_MINISTRY_SCHEDULES = 7;

interface MinistryScheduleSlotForm {
  tempId: string;
  /** "" = none, or "0".."6" (Mon..Sun) */
  dayOfWeek: string;
  date: string;
  startTime: string;
  endTime: string;
  note: string;
}

function slotsToFormState(slots?: MinistryScheduleSlot[] | null): MinistryScheduleSlotForm[] {
  if (!slots || slots.length === 0) return [];
  return slots.map((item, idx) => ({
    tempId: item.uuid || `ms-${idx}-${Date.now()}`,
    dayOfWeek:
      item.dayOfWeek !== undefined && item.dayOfWeek !== null ? String(item.dayOfWeek) : "",
    date: item.date ?? "",
    startTime: item.startTime ?? "",
    endTime: item.endTime ?? "",
    note: item.note ?? "",
  }));
}

function formStateToSlotInputs(slots: MinistryScheduleSlotForm[]): MinistryScheduleSlotInput[] {
  return slots
    .map((s) => ({
      dayOfWeek: s.dayOfWeek === "" || s.dayOfWeek === "__none__" ? null : Number(s.dayOfWeek),
      date: s.date.trim() || null,
      startTime: s.startTime.trim() || null,
      endTime: s.endTime.trim() || null,
      note: s.note.trim() || null,
    }))
    .filter((s) => s.dayOfWeek !== null || s.date || s.startTime || s.endTime || s.note);
}

interface PersonMultiPickerProps {
  people: Person[];
  selectedUuids: string[];
  excludedUuids?: string[];
  onChange: (nextUuids: string[]) => void;
  placeholder: string;
  emptyHint: string;
  chipTone?: "leader" | "member";
}

const PersonMultiPicker: React.FC<PersonMultiPickerProps> = ({
  people,
  selectedUuids,
  excludedUuids = [],
  onChange,
  placeholder,
  emptyHint,
  chipTone = "member",
}) => {
  const selectedSet = useMemo(() => new Set(selectedUuids), [selectedUuids]);
  const excludedSet = useMemo(() => new Set(excludedUuids), [excludedUuids]);
  const peopleById = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of people) map.set(p.uuid, p);
    return map;
  }, [people]);

  const available = useMemo(
    () => people.filter((p) => p.active && !selectedSet.has(p.uuid) && !excludedSet.has(p.uuid)),
    [people, selectedSet, excludedSet]
  );

  return (
    <div className="space-y-1.5">
      <Select
        value=""
        onValueChange={(val) => {
          if (!val || selectedSet.has(val)) return;
          onChange([...selectedUuids, val]);
        }}
        disabled={available.length === 0}
      >
        <SelectTrigger className="h-8 text-xs">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {available.map((p) => (
            <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
              {formatPersonFullName(p)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {selectedUuids.length === 0 ? (
        <div className="text-[10.5px] text-muted-foreground px-1">{emptyHint}</div>
      ) : (
        <div className="flex flex-wrap gap-1">
          {selectedUuids.map((id) => {
            const person = peopleById.get(id);
            const label = person ? formatPersonFullName(person) : id.slice(0, 8);
            return (
              <span
                key={id}
                className={`inline-flex items-center gap-1 rounded-full pl-2 pr-1 py-0.5 text-[10.5px] font-medium border max-w-full ${
                  chipTone === "leader"
                    ? "bg-primary/12 text-primary border-primary/25"
                    : "bg-muted/70 text-foreground border-border/70"
                }`}
              >
                <span className="truncate max-w-[160px]">{label}</span>
                <button
                  type="button"
                  onClick={() => onChange(selectedUuids.filter((x) => x !== id))}
                  className="rounded-full p-0.5 hover:bg-background/60 transition-colors shrink-0"
                  aria-label={`Remove ${label}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface PersistedPosterPrefs {
  presetId?: string;
  paperSize?: PosterPaperSize;
  bgFit?: PosterBackgroundFit;
  overlay?: number;
  description?: string;
  showLogo?: boolean;
  showDenomination?: boolean;
  showAddress?: boolean;
  showPastor?: boolean;
}

function loadPosterPrefs(churchUuid?: string | null): PersistedPosterPrefs {
  try {
    const raw = localStorage.getItem(`church_poster_prefs_${churchUuid || "default"}`);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedPosterPrefs;
  } catch {
    return {};
  }
}

function formatShortIsoDate(isoDate: string, locale: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(parts[0], parts[1] - 1, parts[2]));
}

const MINISTRY_ACCENTS = [
  { bar: "from-amber-500 to-orange-500", badge: "bg-amber-500/15 text-amber-500 border-amber-500/30" },
  { bar: "from-sky-500 to-blue-500", badge: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  { bar: "from-emerald-500 to-teal-500", badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  { bar: "from-violet-500 to-purple-500", badge: "bg-violet-500/15 text-violet-400 border-violet-500/30" },
  { bar: "from-rose-500 to-pink-500", badge: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
];

function getMinistryAccent(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MINISTRY_ACCENTS[hash % MINISTRY_ACCENTS.length];
}

const DENOMINATION_KEYS = [
  "evangelica",
  "pentecostal",
  "bautista",
  "asambleas_de_dios",
  "metodista",
  "presbiteriana",
  "adventista",
  "alianza",
  "iglesia_de_cristo",
  "cuadrangular",
  "luterana",
  "interdenominacional",
  "no_denominacional",
  "otra",
] as const;

const SCHEDULE_EVENT_TYPES: PlannerEventType[] = [
  "culto",
  "oracion",
  "estudio",
  "ensayo",
  "jovenes",
  "especial",
  "otro",
];

function getScheduleTypeBadgeClass(type: string): string {
  switch (type) {
    case "culto":
      return "bg-amber-500/15 text-amber-500 border-amber-500/30";
    case "oracion":
      return "bg-sky-500/15 text-sky-400 border-sky-500/30";
    case "estudio":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    case "ensayo":
      return "bg-violet-500/15 text-violet-400 border-violet-500/30";
    case "jovenes":
      return "bg-pink-500/15 text-pink-400 border-pink-500/30";
    case "especial":
      return "bg-orange-500/15 text-orange-400 border-orange-500/30";
    default:
      return "bg-muted text-muted-foreground border-border/70";
  }
}

export const ChurchWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const {
    activeUser,
    church,
    setChurch,
    requestedChurchTab,
    clearRequestedChurchTab,
    setBreadcrumbSubLabel,
  } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const isAdmin = activeUser?.role === "Administrator";

  const screensaverLogo = useProjectionStore((s) => s.screensaverLogo);
  const setScreensaverLogo = useProjectionStore((s) => s.setScreensaverLogo);

  const [activeTab, setActiveTab] = useState<ChurchTab>("general");
  const [schedules, setSchedules] = useState<ChurchSchedule[]>([]);
  const [ministries, setMinistries] = useState<ChurchMinistry[]>([]);
  const [spaces, setSpaces] = useState<ChurchSpace[]>([]);
  const [missionDonations, setMissionDonations] = useState<MissionDonation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const peopleCount = people.length;

  // Church identity form state
  const [churchName, setChurchName] = useState(church?.name ?? "");
  const [churchAddress, setChurchAddress] = useState(church?.address ?? "");
  const [churchPastor, setChurchPastor] = useState(church?.pastor ?? "");
  const [churchCcli, setChurchCcli] = useState(church?.ccliNumber ?? "");
  const [churchDenom, setChurchDenom] = useState(church?.denomination ?? "__none__");
  const [churchDenomOther, setChurchDenomOther] = useState(church?.denominationOther ?? "");

  // Security tab state (Admin only)
  const [regenRecoveryOpen, setRegenRecoveryOpen] = useState(false);
  const [regenAdminPass, setRegenAdminPass] = useState("");
  const [regeneratingRecovery, setRegeneratingRecovery] = useState(false);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState<string | null>(null);

  // Schedule table search + trash + pagination + modal state
  const [showScheduleTrash, setShowScheduleTrash] = useState(false);
  const [trashedSchedules, setTrashedSchedules] = useState<ChurchSchedule[]>([]);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [schedulePage, setSchedulePage] = useState(1);
  const scheduleSearchRef = useRef<HTMLInputElement | null>(null);
  const schedulesTableRef = useRef<HTMLDivElement | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingScheduleUuid, setEditingScheduleUuid] = useState<string | null>(null);
  const [schedDay, setSchedDay] = useState("6"); // Sunday default
  const [schedStart, setSchedStart] = useState("17:00");
  const [schedEnd, setSchedEnd] = useState("18:00");
  const [schedType, setSchedType] = useState<string>("culto");
  const [schedTitle, setSchedTitle] = useState("");
  const [schedSpaceUuid, setSchedSpaceUuid] = useState<string>("__none__");
  const [schedLocation, setSchedLocation] = useState("");
  const [schedDesc, setSchedDesc] = useState("");
  const [schedActive, setSchedActive] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const {
    pageSize: schedulePageSize,
    autoPageSize: scheduleAutoPageSize,
    isAutoPageSize: isScheduleAutoPageSize,
    setManualPageSize: setScheduleManualPageSize,
  } = useAutoPageSize(schedulesTableRef, {
    rowHeight: 58,
    minRows: 4,
    maxRows: 50,
    fallback: 8,
    paddingY: 40,
    reattachKey: activeTab,
  });

  // Promotional poster state (persisted in localStorage per church)
  const initialPosterPrefs = useMemo(() => loadPosterPrefs(church?.uuid), [church?.uuid]);
  const [posterPresetId, setPosterPresetId] = useState<string>(
    initialPosterPrefs.presetId ?? "midnight"
  );
  const [posterPaperSize, setPosterPaperSize] = useState<PosterPaperSize>(
    initialPosterPrefs.paperSize ?? "a4"
  );
  const [posterBgUrl, setPosterBgUrl] = useState<string | null>(null);
  const [posterBgFit, setPosterBgFit] = useState<PosterBackgroundFit>(
    initialPosterPrefs.bgFit ?? "cover"
  );
  const [posterOverlay, setPosterOverlay] = useState<number>(initialPosterPrefs.overlay ?? 0.55);
  const [posterDescription, setPosterDescription] = useState<string>(
    initialPosterPrefs.description ?? ""
  );
  const [posterShowLogo, setPosterShowLogo] = useState<boolean>(
    initialPosterPrefs.showLogo ?? true
  );
  const [posterShowDenomination, setPosterShowDenomination] = useState<boolean>(
    initialPosterPrefs.showDenomination ?? true
  );
  const [posterShowAddress, setPosterShowAddress] = useState<boolean>(
    initialPosterPrefs.showAddress ?? true
  );
  const [posterShowPastor, setPosterShowPastor] = useState<boolean>(
    initialPosterPrefs.showPastor ?? true
  );
  const [exportingPoster, setExportingPoster] = useState(false);
  const posterHeaderRef = useRef<HTMLDivElement | null>(null);
  const posterHeaderLeftRef = useRef<HTMLDivElement | null>(null);
  const collapsePosterActions = useHeaderActionsCollapse(
    posterHeaderRef,
    posterHeaderLeftRef,
    { buttonCount: 3, deps: [activeTab, locale] }
  );

  useEffect(() => {
    try {
      const payload: PersistedPosterPrefs = {
        presetId: posterPresetId,
        paperSize: posterPaperSize,
        bgFit: posterBgFit,
        overlay: posterOverlay,
        description: posterDescription,
        showLogo: posterShowLogo,
        showDenomination: posterShowDenomination,
        showAddress: posterShowAddress,
        showPastor: posterShowPastor,
      };
      localStorage.setItem(
        `church_poster_prefs_${church?.uuid || "default"}`,
        JSON.stringify(payload)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    church?.uuid,
    posterPresetId,
    posterPaperSize,
    posterBgFit,
    posterOverlay,
    posterDescription,
    posterShowLogo,
    posterShowDenomination,
    posterShowAddress,
    posterShowPastor,
  ]);

  // Ministry / Group create (right floating pane) + edit modal + trash + search state
  const [showMinistryTrash, setShowMinistryTrash] = useState(false);
  const [trashedMinistries, setTrashedMinistries] = useState<ChurchMinistry[]>([]);
  const [ministrySearch, setMinistrySearch] = useState("");
  const [ministryPage, setMinistryPage] = useState(1);
  const ministrySearchRef = useRef<HTMLInputElement | null>(null);
  const ministriesGridRef = useRef<HTMLDivElement | null>(null);

  // Create form state (right side pane)
  const [newMinKind, setNewMinKind] = useState<ChurchMinistryKind>("ministry");
  const [newMinScope, setNewMinScope] = useState<ChurchMinistryScope>("church");
  const [newMinIsMissionary, setNewMinIsMissionary] = useState(false);
  const [newMinName, setNewMinName] = useState("");
  const [newMinDesc, setNewMinDesc] = useState("");
  const [newMinLeaderUuids, setNewMinLeaderUuids] = useState<string[]>([]);
  const [newMinMemberUuids, setNewMinMemberUuids] = useState<string[]>([]);
  const [newMinSchedules, setNewMinSchedules] = useState<MinistryScheduleSlotForm[]>([]);
  const [newMinActive, setNewMinActive] = useState(true);
  const [creatingMinistry, setCreatingMinistry] = useState(false);

  // Edit modal state (edit-only)
  const [ministryModalOpen, setMinistryModalOpen] = useState(false);
  const [editingMinistryUuid, setEditingMinistryUuid] = useState<string | null>(null);
  const [minKind, setMinKind] = useState<ChurchMinistryKind>("ministry");
  const [minScope, setMinScope] = useState<ChurchMinistryScope>("church");
  const [minIsMissionary, setMinIsMissionary] = useState(false);
  const [minName, setMinName] = useState("");
  const [minDesc, setMinDesc] = useState("");
  const [minLeaderUuids, setMinLeaderUuids] = useState<string[]>([]);
  const [minMemberUuids, setMinMemberUuids] = useState<string[]>([]);
  const [minSchedules, setMinSchedules] = useState<MinistryScheduleSlotForm[]>([]);
  const [minActive, setMinActive] = useState(true);
  const [savingMinistry, setSavingMinistry] = useState(false);

  const {
    pageSize: ministryPageSize,
    autoPageSize: ministryAutoPageSize,
    isAutoPageSize: isMinistryAutoPageSize,
    setManualPageSize: setMinistryManualPageSize,
  } = useAutoPageSize(ministriesGridRef, {
    rowHeight: 56,
    minRows: 4,
    maxRows: 50,
    fallback: 8,
    paddingY: 40,
    reattachKey: activeTab,
  });

  useEffect(() => {
    setChurchName(church?.name ?? "");
    setChurchAddress(church?.address ?? "");
    setChurchPastor(church?.pastor ?? "");
    setChurchCcli(church?.ccliNumber ?? "");
    setChurchDenom(church?.denomination || "__none__");
    setChurchDenomOther(church?.denominationOther ?? "");
  }, [church]);

  // Handle requestedChurchTab from store (e.g. FAQ links to church/people/users)
  useEffect(() => {
    if (!requestedChurchTab) return;
    if (
      requestedChurchTab === "general" ||
      requestedChurchTab === "schedules" ||
      requestedChurchTab === "ministries" ||
      requestedChurchTab === "spaces" ||
      requestedChurchTab === "missions" ||
      (isAdmin &&
        (requestedChurchTab === "people" ||
          requestedChurchTab === "users" ||
          requestedChurchTab === "security"))
    ) {
      setActiveTab(requestedChurchTab as ChurchTab);
    }
    clearRequestedChurchTab();
  }, [requestedChurchTab, isAdmin, clearRequestedChurchTab]);

  // If non-admin somehow had an admin-only tab active, bounce to general
  useEffect(() => {
    if (!isAdmin && (activeTab === "people" || activeTab === "users" || activeTab === "security")) {
      setActiveTab("general");
    }
  }, [isAdmin, activeTab]);

  const loadAll = async () => {
    try {
      const [scheds, mins, spcs, donations, usrs, ppl] = await Promise.all([
        api.listChurchSchedules().catch(() => []),
        api.listChurchMinistries().catch(() => []),
        api.listChurchSpaces().catch(() => []),
        api.listMissionDonations().catch(() => []),
        isAdmin ? api.listAllUsers().catch(() => []) : Promise.resolve([]),
        api.listPeople(false).catch(() => []),
      ]);
      setSchedules(scheds);
      setMinistries(mins);
      setSpaces(spcs);
      setMissionDonations(donations);
      setUsers(usrs);
      setPeople(ppl);
    } catch (err) {
      showErrorDialog(t("churchAdmin.loadError"), err);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isAdmin]);

  const loadScheduleTrash = async () => {
    try {
      setTrashedSchedules(await api.listChurchSchedules(true));
    } catch {
      setTrashedSchedules([]);
    }
  };

  const loadMinistryTrash = async () => {
    try {
      setTrashedMinistries(await api.listChurchMinistries(true));
    } catch {
      setTrashedMinistries([]);
    }
  };

  useEffect(() => {
    if (showScheduleTrash) void loadScheduleTrash();
  }, [showScheduleTrash]);

  useEffect(() => {
    if (showMinistryTrash) void loadMinistryTrash();
  }, [showMinistryTrash]);

  const dayNames = useMemo(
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

  const denominationLabel = (key?: string | null, other?: string | null) => {
    if (!key || key === "__none__") return "";
    if (key === "otra") return other?.trim() || t("churchAdmin.denom_otra");
    const map: Record<string, string> = {
      evangelica: t("churchAdmin.denom_evangelica"),
      pentecostal: t("churchAdmin.denom_pentecostal"),
      bautista: t("churchAdmin.denom_bautista"),
      asambleas_de_dios: t("churchAdmin.denom_asambleas_de_dios"),
      metodista: t("churchAdmin.denom_metodista"),
      presbiteriana: t("churchAdmin.denom_presbiteriana"),
      adventista: t("churchAdmin.denom_adventista"),
      alianza: t("churchAdmin.denom_alianza"),
      iglesia_de_cristo: t("churchAdmin.denom_iglesia_de_cristo"),
      cuadrangular: t("churchAdmin.denom_cuadrangular"),
      luterana: t("churchAdmin.denom_luterana"),
      interdenominacional: t("churchAdmin.denom_interdenominacional"),
      no_denominacional: t("churchAdmin.denom_no_denominacional"),
      otra: t("churchAdmin.denom_otra"),
    };
    return map[key] ?? key;
  };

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

  const resolvedDenomination = denominationLabel(
    church?.denomination,
    church?.denominationOther
  );

  const isChurchDirty = useMemo(() => {
    return (
      churchName !== (church?.name ?? "") ||
      churchAddress !== (church?.address ?? "") ||
      churchPastor !== (church?.pastor ?? "") ||
      churchCcli !== (church?.ccliNumber ?? "") ||
      churchDenom !== (church?.denomination || "__none__") ||
      (churchDenom === "otra" && churchDenomOther !== (church?.denominationOther ?? ""))
    );
  }, [church, churchName, churchAddress, churchPastor, churchCcli, churchDenom, churchDenomOther]);

  const posterOptions: SchedulePosterOptions = useMemo(
    () => ({
      churchName: church?.name || t("nav.church"),
      denomination: resolvedDenomination || null,
      address: church?.address || null,
      pastor: church?.pastor || null,
      logoDataUrl: screensaverLogo?.dataUrl ?? null,
      schedules,
      dayNames,
      headingTitle: t("churchAdmin.posterHeading"),
      pastorPrefix: t("settingsChurch.pastorLabel"),
      emptyText: t("churchAdmin.emptySchedulesTitle"),
      presetId: posterPresetId,
      paperSize: posterPaperSize,
      backgroundImageUrl: posterBgUrl,
      backgroundImageFit: posterBgFit,
      overlayOpacity: posterOverlay,
      description: posterDescription.trim() || null,
      showLogo: posterShowLogo,
      showDenomination: posterShowDenomination,
      showAddress: posterShowAddress,
      showPastor: posterShowPastor,
    }),
    [
      church,
      resolvedDenomination,
      screensaverLogo?.dataUrl,
      schedules,
      dayNames,
      t,
      posterPresetId,
      posterPaperSize,
      posterBgUrl,
      posterBgFit,
      posterOverlay,
      posterDescription,
      posterShowLogo,
      posterShowDenomination,
      posterShowAddress,
      posterShowPastor,
    ]
  );

  const activePreset =
    POSTER_PRESETS.find((p) => p.id === posterPresetId) ?? POSTER_PRESETS[0];
  const isPosterLight = Boolean(activePreset.isLight && !posterBgUrl);

  const sourceSchedules = showScheduleTrash ? trashedSchedules : schedules;

  const filteredSchedules = useMemo(() => {
    const q = normalizeSearchText(scheduleSearch);
    if (!q) return sourceSchedules;
    return sourceSchedules.filter((sc) => {
      const hay = normalizeSearchText(
        [
          dayNames[sc.dayOfWeek] ?? "",
          sc.startTime,
          sc.endTime ?? "",
          sc.title,
          eventTypeLabel(sc.eventType),
          sc.spaceName ?? "",
          sc.location ?? "",
          sc.description ?? "",
        ].join(" ")
      );
      return hay.includes(q);
    });
  }, [sourceSchedules, scheduleSearch, dayNames, locale]);

  const totalSchedulePages = Math.max(1, Math.ceil(filteredSchedules.length / schedulePageSize));

  useEffect(() => {
    if (schedulePage > totalSchedulePages) {
      setSchedulePage(totalSchedulePages);
    }
  }, [schedulePage, totalSchedulePages]);

  const paginatedSchedules = useMemo(() => {
    const start = (schedulePage - 1) * schedulePageSize;
    return filteredSchedules.slice(start, start + schedulePageSize);
  }, [filteredSchedules, schedulePage, schedulePageSize]);

  const handleScheduleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = schedulesTableRef.current?.querySelectorAll<HTMLElement>(
      '[data-schedule-item="true"]'
    );
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleScheduleItemKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    onActivate?: () => void
  ) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === "Enter" || e.key === " ") && onActivate) {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      schedulesTableRef.current?.querySelectorAll<HTMLElement>('[data-schedule-item="true"]') ?? []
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
        scheduleSearchRef.current?.focus();
      }
    }
  };

  const handleToggleScheduleActive = async (sc: ChurchSchedule, nextActive: boolean) => {
    const ok = await confirmAction({
      title: nextActive
        ? t("churchAdmin.activateScheduleConfirmTitle", { title: sc.title })
        : t("churchAdmin.deactivateScheduleConfirmTitle", { title: sc.title }),
      description: nextActive
        ? t("churchAdmin.activateScheduleConfirmDesc")
        : t("churchAdmin.deactivateScheduleConfirmDesc"),
      confirmLabel: nextActive ? t("churchAdmin.activateBtn") : t("churchAdmin.deactivateBtn"),
      variant: nextActive ? "default" : "destructive",
    });
    if (!ok) return;
    try {
      await api.saveChurchSchedule({
        uuid: sc.uuid,
        dayOfWeek: sc.dayOfWeek,
        startTime: sc.startTime,
        endTime: sc.endTime ?? null,
        eventType: sc.eventType,
        title: sc.title,
        spaceUuid: sc.spaceUuid ?? null,
        location: sc.location ?? null,
        description: sc.description ?? null,
        active: nextActive,
      });
      notifySuccess(t("churchAdmin.scheduleUpdatedTitle"), sc.title);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.scheduleSaveError"), err);
    }
  };

  const activeSchedulesByDay = useMemo(() => {
    const map = new Map<number, ChurchSchedule[]>();
    for (const s of schedules.filter((x) => x.active)) {
      const list = map.get(s.dayOfWeek) ?? [];
      list.push(s);
      map.set(s.dayOfWeek, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [schedules]);

  const sourceMinistries = showMinistryTrash ? trashedMinistries : ministries;

  const filteredMinistries = useMemo(() => {
    const q = normalizeSearchText(ministrySearch);
    if (!q) return sourceMinistries;
    return sourceMinistries.filter((m) => {
      const slotText = (m.schedules ?? [])
        .map((s) =>
          [
            s.dayOfWeek !== null && s.dayOfWeek !== undefined ? dayNames[s.dayOfWeek] ?? "" : "",
            s.date ?? "",
            s.startTime ?? "",
            s.endTime ?? "",
            s.note ?? "",
          ].join(" ")
        )
        .join(" ");
      const peopleText = [...(m.leaders ?? []), ...(m.members ?? [])]
        .map((p) => formatPersonFullName(p))
        .join(" ");
      const kindLabel =
        m.kind === "group" ? t("churchAdmin.kindGroup") : t("churchAdmin.kindMinistry");
      const hay = normalizeSearchText(
        [m.name, kindLabel, m.description ?? "", peopleText, slotText].join(" ")
      );
      return hay.includes(q);
    });
  }, [sourceMinistries, ministrySearch, dayNames, t]);

  const totalMinistryPages = Math.max(1, Math.ceil(filteredMinistries.length / ministryPageSize));

  useEffect(() => {
    if (ministryPage > totalMinistryPages) {
      setMinistryPage(totalMinistryPages);
    }
  }, [ministryPage, totalMinistryPages]);

  const paginatedMinistries = useMemo(() => {
    const start = (ministryPage - 1) * ministryPageSize;
    return filteredMinistries.slice(start, start + ministryPageSize);
  }, [filteredMinistries, ministryPage, ministryPageSize]);

  const handleMinistrySearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = ministriesGridRef.current?.querySelectorAll<HTMLElement>(
      '[data-ministry-item="true"]'
    );
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleMinistryItemKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    onActivate?: () => void
  ) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === "Enter" || e.key === " ") && onActivate) {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      ministriesGridRef.current?.querySelectorAll<HTMLElement>('[data-ministry-item="true"]') ?? []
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
        ministrySearchRef.current?.focus();
      }
    }
  };

  // Handlers
  const openCreateSchedule = () => {
    setEditingScheduleUuid(null);
    setSchedDay("6");
    setSchedStart("17:00");
    setSchedEnd("18:00");
    setSchedType("culto");
    setSchedTitle("");
    setSchedSpaceUuid("__none__");
    setSchedLocation("");
    setSchedDesc("");
    setSchedActive(true);
    setScheduleModalOpen(true);
  };

  const openEditSchedule = (sc: ChurchSchedule) => {
    setEditingScheduleUuid(sc.uuid);
    setSchedDay(String(sc.dayOfWeek));
    setSchedStart(sc.startTime);
    setSchedEnd(sc.endTime ?? "");
    setSchedType(sc.eventType);
    setSchedTitle(sc.title);
    setSchedSpaceUuid(sc.spaceUuid || "__none__");
    setSchedLocation(sc.location ?? "");
    setSchedDesc(sc.description ?? "");
    setSchedActive(sc.active);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim() || !schedStart.trim()) return;
    setSavingSchedule(true);
    try {
      await api.saveChurchSchedule({
        uuid: editingScheduleUuid,
        dayOfWeek: Number(schedDay),
        startTime: schedStart.trim(),
        endTime: schedEnd.trim() || null,
        eventType: schedType,
        title: schedTitle.trim(),
        spaceUuid: schedSpaceUuid !== "__none__" ? schedSpaceUuid : null,
        location: schedLocation.trim() || null,
        description: schedDesc.trim() || null,
        active: schedActive,
      });
      notifySuccess(
        editingScheduleUuid
          ? t("churchAdmin.scheduleUpdatedTitle")
          : t("churchAdmin.scheduleCreatedTitle"),
        schedTitle.trim()
      );
      setScheduleModalOpen(false);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.scheduleSaveError"), err);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = async (sc: ChurchSchedule) => {
    const ok = await confirmAction({
      title: t("churchAdmin.deleteScheduleConfirmTitle", { title: sc.title }),
      description: t("churchAdmin.deleteScheduleConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteChurchSchedule(sc.uuid);
      notifySuccess(t("churchAdmin.scheduleDeletedTitle"), sc.title);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.scheduleDeleteError"), err);
    }
  };

  const handleExportPosterPdf = async () => {
    setExportingPoster(true);
    try {
      const safeName = (church?.name || "horarios_iglesia")
        .trim()
        .replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s-_]/g, "")
        .replace(/\s+/g, "_");
      const targetPath = await saveFileDialog({
        defaultPath: `${safeName || "horarios"}_horarios.pdf`,
        filters: [{ name: t("setlistsExtra.pdfFilterName"), extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      const pdfBytes = await exportSchedulePosterPdfBytes(posterOptions);
      await writeFile(targetPath, pdfBytes);
      notifySuccess(
        t("churchAdmin.posterPdfExportedTitle"),
        t("churchAdmin.posterPdfExportedDesc", { path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("churchAdmin.posterPdfError"), err);
    } finally {
      setExportingPoster(false);
    }
  };

  const handleExportPosterPng = async () => {
    setExportingPoster(true);
    try {
      const safeName = (church?.name || "horarios_iglesia")
        .trim()
        .replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s-_]/g, "")
        .replace(/\s+/g, "_");
      const targetPath = await saveFileDialog({
        defaultPath: `${safeName || "horarios"}_horarios.png`,
        filters: [{ name: t("churchAdmin.posterPngFilterName"), extensions: ["png"] }],
      });
      if (!targetPath) return;
      const pngBytes = await exportSchedulePosterPngBytes(posterOptions);
      await writeFile(targetPath, pngBytes);
      notifySuccess(
        t("churchAdmin.posterPngExportedTitle"),
        t("churchAdmin.posterPdfExportedDesc", { path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("churchAdmin.posterPngError"), err);
    } finally {
      setExportingPoster(false);
    }
  };

  const handlePrintPoster = async () => {
    setExportingPoster(true);
    try {
      await printSchedulePoster(posterOptions);
    } catch (err) {
      showErrorDialog(t("churchAdmin.posterPrintError"), err);
    } finally {
      setExportingPoster(false);
    }
  };

  const handleCreateMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMinName.trim()) return;
    setCreatingMinistry(true);
    try {
      await api.saveChurchMinistry({
        uuid: null,
        name: newMinName.trim(),
        kind: newMinKind,
        scope: newMinScope,
        isMissionary: newMinIsMissionary,
        description: newMinDesc.trim() || null,
        leaderPersonUuids: newMinLeaderUuids,
        memberPersonUuids: newMinMemberUuids,
        schedules: formStateToSlotInputs(newMinSchedules),
        active: newMinActive,
      });
      notifySuccess(t("churchAdmin.ministryCreatedTitle"), newMinName.trim());
      setNewMinKind("ministry");
      setNewMinScope("church");
      setNewMinIsMissionary(false);
      setNewMinName("");
      setNewMinDesc("");
      setNewMinLeaderUuids([]);
      setNewMinMemberUuids([]);
      setNewMinSchedules([]);
      setNewMinActive(true);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.ministrySaveError"), err);
    } finally {
      setCreatingMinistry(false);
    }
  };

  const openEditMinistry = (m: ChurchMinistry) => {
    setEditingMinistryUuid(m.uuid);
    setMinKind(m.kind === "group" ? "group" : "ministry");
    setMinScope(m.scope === "external" ? "external" : "church");
    setMinIsMissionary(Boolean(m.isMissionary));
    setMinName(m.name);
    setMinDesc(m.description ?? "");
    setMinLeaderUuids((m.leaders ?? []).map((p) => p.uuid));
    setMinMemberUuids((m.members ?? []).map((p) => p.uuid));
    setMinSchedules(slotsToFormState(m.schedules));
    setMinActive(m.active);
    setMinistryModalOpen(true);
  };

  const handleToggleMinistryActive = async (m: ChurchMinistry, nextActive: boolean) => {
    const ok = await confirmAction({
      title: nextActive
        ? t("churchAdmin.activateMinistryConfirmTitle", { name: m.name })
        : t("churchAdmin.deactivateMinistryConfirmTitle", { name: m.name }),
      description: nextActive
        ? t("churchAdmin.activateMinistryConfirmDesc")
        : t("churchAdmin.deactivateMinistryConfirmDesc"),
      confirmLabel: nextActive ? t("churchAdmin.activateBtn") : t("churchAdmin.deactivateBtn"),
      variant: nextActive ? "default" : "destructive",
    });
    if (!ok) return;
    try {
      await api.saveChurchMinistry({
        uuid: m.uuid,
        name: m.name,
        kind: m.kind === "group" ? "group" : "ministry",
        scope: m.scope === "external" ? "external" : "church",
        isMissionary: Boolean(m.isMissionary),
        description: m.description ?? null,
        leaderPersonUuids: (m.leaders ?? []).map((p) => p.uuid),
        memberPersonUuids: (m.members ?? []).map((p) => p.uuid),
        schedules: (m.schedules ?? []).map((s) => ({
          dayOfWeek: s.dayOfWeek ?? null,
          date: s.date ?? null,
          startTime: s.startTime ?? null,
          endTime: s.endTime ?? null,
          note: s.note ?? null,
        })),
        sortOrder: m.sortOrder,
        active: nextActive,
      });
      notifySuccess(t("churchAdmin.ministryUpdatedTitle"), m.name);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.ministrySaveError"), err);
    }
  };

  const handleSaveMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMinistryUuid || !minName.trim()) return;
    setSavingMinistry(true);
    try {
      await api.saveChurchMinistry({
        uuid: editingMinistryUuid,
        name: minName.trim(),
        kind: minKind,
        scope: minScope,
        isMissionary: minIsMissionary,
        description: minDesc.trim() || null,
        leaderPersonUuids: minLeaderUuids,
        memberPersonUuids: minMemberUuids,
        schedules: formStateToSlotInputs(minSchedules),
        active: minActive,
      });
      notifySuccess(t("churchAdmin.ministryUpdatedTitle"), minName.trim());
      setMinistryModalOpen(false);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.ministrySaveError"), err);
    } finally {
      setSavingMinistry(false);
    }
  };

  const handleDeleteMinistry = async (m: ChurchMinistry) => {
    const ok = await confirmAction({
      title: t("churchAdmin.deleteMinistryConfirmTitle", { name: m.name }),
      description: t("churchAdmin.deleteMinistryConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteChurchMinistry(m.uuid);
      notifySuccess(t("churchAdmin.ministryDeletedTitle"), m.name);
      await loadAll();
    } catch (err) {
      showErrorDialog(t("churchAdmin.ministryDeleteError"), err);
    }
  };

  const handleRegenerateRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regenAdminPass) return;
    setRegeneratingRecovery(true);
    try {
      const code = await api.regenerateRecoveryCode(regenAdminPass);
      setGeneratedRecoveryCode(code);
      setRegenAdminPass("");
      notifySuccess(
        t("settingsExtra.regenSuccessTitle"),
        t("settingsExtra.regenSuccessDesc")
      );
    } catch (err) {
      showErrorDialog(t("settingsExtra.regenError"), err);
    } finally {
      setRegeneratingRecovery(false);
    }
  };

  const tabs = useMemo(() => {
    const list: { id: ChurchTab; label: string; icon: React.ReactNode; badge?: number | null }[] = [
      {
        id: "general",
        label: t("churchAdmin.tabGeneral"),
        icon: <Building2 className="h-3.5 w-3.5" />,
      },
      {
        id: "schedules",
        label: t("churchAdmin.tabSchedules"),
        icon: <CalendarClock className="h-3.5 w-3.5" />,
        badge: schedules.length,
      },
      {
        id: "ministries",
        label: t("churchAdmin.tabMinistries"),
        icon: <Users className="h-3.5 w-3.5" />,
        badge: ministries.length,
      },
      {
        id: "spaces",
        label: t("churchAdmin.tabSpaces"),
        icon: <DoorOpen className="h-3.5 w-3.5" />,
        badge: spaces.length,
      },
      {
        id: "missions",
        label: t("churchAdmin.tabMissions"),
        icon: <Globe className="h-3.5 w-3.5" />,
        badge: missionDonations.length,
      },
    ];
    if (isAdmin) {
      list.push(
        {
          id: "people",
          label: t("settings.people"),
          icon: <UserCheck className="h-3.5 w-3.5" />,
          badge: peopleCount,
        },
        {
          id: "users",
          label: t("settings.users"),
          icon: <UserCog className="h-3.5 w-3.5" />,
          badge: users.length,
        },
        {
          id: "security",
          label: t("churchAdmin.tabSecurity"),
          icon: <ShieldCheck className="h-3.5 w-3.5" />,
        }
      );
    }
    return list;
  }, [
    isAdmin,
    schedules.length,
    ministries.length,
    spaces.length,
    missionDonations.length,
    peopleCount,
    users.length,
    t,
  ]);

  useEffect(() => {
    const currentTab = tabs.find((item) => item.id === activeTab);
    setBreadcrumbSubLabel(
      currentTab
        ? {
            tab: "church",
            label: currentTab.label,
            onTabClick: activeTab !== "general" ? () => setActiveTab("general") : undefined,
          }
        : null
    );
    return () => setBreadcrumbSubLabel(null);
  }, [activeTab, tabs, setBreadcrumbSubLabel]);

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
        <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <CardHeader className="h-[56px] py-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Church className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("nav.church")}</CardTitle>
              {resolvedDenomination && (
                <Badge variant="secondary" className="hidden sm:inline-flex shrink-0">
                  {resolvedDenomination}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isAdmin ? (
                <Badge variant="secondary">{t("settingsExtra.adminBadge")}</Badge>
              ) : (
                <Badge variant="outline">{t("churchAdmin.readOnlyBadge")}</Badge>
              )}
            </div>
          </CardHeader>

          <SidePaneTabBar
            tabs={tabs}
            activeTab={activeTab}
            onTabChange={(id) => setActiveTab(id)}
          />

          {/* TAB 1: GENERAL */}
          {activeTab === "general" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Public Overview Banner (visible to all roles) */}
              <section className="rounded-2xl border border-border/70 bg-gradient-to-br from-primary/10 via-muted/30 to-background p-5 flex flex-wrap items-center gap-4">
                {screensaverLogo?.dataUrl ? (
                  <img
                    src={screensaverLogo.dataUrl}
                    alt={t("settingsChurch.logoAlt")}
                    className="h-16 w-16 rounded-xl border border-border bg-slate-950 object-contain p-1.5 shrink-0 shadow-sm"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-xl border border-border/70 bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Church className="h-7 w-7" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold truncate">
                      {church?.name || t("nav.church")}
                    </h2>
                    {resolvedDenomination && (
                      <Badge variant="secondary">{resolvedDenomination}</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    {church?.pastor && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {t("settingsChurch.pastorLabel")}: {church.pastor}
                        </span>
                      </span>
                    )}
                    {church?.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        <span>{church.address}</span>
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {isAdmin && (
                <>
                  {/* 1. Church Identity + Denomination */}
                  <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-xs font-semibold flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 text-primary" />
                          <span>{t("settingsChurch.infoTitle")}</span>
                        </h3>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {t("settingsChurch.infoDesc")}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={!isChurchDirty || !churchName.trim()}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: t("settingsChurch.saveInfoConfirmTitle"),
                            description: t("settingsChurch.saveInfoConfirmDesc", {
                              name: churchName,
                            }),
                            confirmLabel: t("common.save"),
                          });
                          if (!ok) return;
                          try {
                            const updated = await api.updateChurchConfig(
                              churchName,
                              churchAddress || undefined,
                              churchPastor || undefined,
                              churchCcli || undefined,
                              churchDenom === "__none__" ? undefined : churchDenom,
                              churchDenom === "otra" ? churchDenomOther || undefined : undefined
                            );
                            setChurch(updated);
                            notifySuccess(
                              t("settingsChurch.churchUpdatedTitle"),
                              t("settingsChurch.churchUpdatedDesc")
                            );
                          } catch (err) {
                            showErrorDialog(t("settingsChurch.saveInfoError"), err);
                          }
                        }}
                      >
                        <Save className="h-3.5 w-3.5" />
                        {t("settingsChurch.saveInfoBtn")}
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <label className="space-y-1.5">
                        <span className="font-medium">{t("settingsChurch.nameLabel")}</span>
                        <Input
                          leftIcon={<Church />}
                          maxLength={100}
                          value={churchName}
                          onChange={(e) => setChurchName(e.target.value)}
                        />
                      </label>

                      <div className="space-y-1.5">
                        <span className="font-medium block">
                          {t("churchAdmin.denominationLabel")}
                        </span>
                        <Select value={churchDenom} onValueChange={setChurchDenom}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__" className="text-xs">
                              {t("churchAdmin.denominationNone")}
                            </SelectItem>
                            {DENOMINATION_KEYS.map((dk) => (
                              <SelectItem key={dk} value={dk} className="text-xs">
                                {denominationLabel(dk)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {churchDenom === "otra" && (
                        <label className="space-y-1.5 md:col-span-2">
                          <span className="font-medium">
                            {t("churchAdmin.denominationOtherLabel")}
                          </span>
                          <Input
                            maxLength={100}
                            value={churchDenomOther}
                            onChange={(e) => setChurchDenomOther(e.target.value)}
                            placeholder={t("churchAdmin.denominationOtherPlaceholder")}
                          />
                        </label>
                      )}

                      <label className="space-y-1.5">
                        <span className="font-medium">{t("settingsChurch.pastorLabel")}</span>
                        <Input
                          leftIcon={<Users />}
                          maxLength={100}
                          value={churchPastor}
                          onChange={(e) => setChurchPastor(e.target.value)}
                          placeholder={t("settingsChurch.pastorPlaceholder")}
                        />
                      </label>

                      <label className="space-y-1.5">
                        <span className="font-medium">{t("settingsChurch.addressLabel")}</span>
                        <Input
                          leftIcon={<MapPin />}
                          maxLength={200}
                          value={churchAddress}
                          onChange={(e) => setChurchAddress(e.target.value)}
                        />
                      </label>

                      <label className="space-y-1.5">
                        <span className="font-medium">{t("settingsChurch.ccliLabel")}</span>
                        <Input
                          leftIcon={<Hash />}
                          maxLength={32}
                          value={churchCcli}
                          onChange={(e) => setChurchCcli(e.target.value)}
                        />
                      </label>
                    </div>
                  </section>

                  {/* 2. Church Logo */}
                  <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Upload className="h-3.5 w-3.5 text-primary" />
                        <span>{t("settingsChurch.logoTitle")}</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("settingsChurch.logoDesc")}
                      </p>
                    </div>
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {screensaverLogo?.dataUrl ? (
                            <img
                              src={screensaverLogo.dataUrl}
                              alt={t("settingsChurch.logoAlt")}
                              className="h-12 w-12 rounded-lg border border-border bg-slate-950 object-contain p-1 shrink-0"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-lg border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground shrink-0">
                              {t("settingsChurch.logoPlaceholder")}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-xs">
                              {screensaverLogo?.dataUrl
                                ? t("settingsChurch.logoLoaded")
                                : t("settingsChurch.logoEmpty")}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t("settingsChurch.logoHint")}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <label className="inline-flex">
                            <input
                              type="file"
                              accept="image/png,image/webp,image/jpeg,image/svg+xml"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                if (!file) return;
                                if (file.size > 2 * 1024 * 1024) {
                                  showErrorDialog(
                                    t("settingsChurch.logoTooBigTitle"),
                                    t("settingsChurch.logoTooBigDesc")
                                  );
                                  return;
                                }
                                const reader = new FileReader();
                                reader.onload = () => {
                                  if (typeof reader.result !== "string") return;
                                  const dataUrl = reader.result;
                                  const img = new Image();
                                  img.onload = () => {
                                    if (img.naturalWidth > 300 || img.naturalHeight > 300) {
                                      showErrorDialog(
                                        t("settingsChurch.logoDimsTitle"),
                                        t("settingsChurch.logoDimsDesc", {
                                          width: img.naturalWidth,
                                          height: img.naturalHeight,
                                        })
                                      );
                                      return;
                                    }
                                    setScreensaverLogo({
                                      dataUrl,
                                      position: screensaverLogo?.position ?? "center",
                                      visibility: screensaverLogo?.visibility ?? "screensaver",
                                      slideCounterPosition:
                                        screensaverLogo?.slideCounterPosition ?? "auto",
                                      size: screensaverLogo?.size ?? 100,
                                    });
                                    notifySuccess(
                                      t("settingsChurch.logoUpdatedTitle"),
                                      t("settingsChurch.logoUpdatedDesc")
                                    );
                                  };
                                  img.onerror = () => {
                                    showErrorDialog(
                                      t("settingsChurch.logoInvalidTitle"),
                                      t("settingsChurch.logoInvalidDesc")
                                    );
                                  };
                                  img.src = dataUrl;
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                            <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/50 text-primary hover:bg-primary/10 text-xs font-medium cursor-pointer transition-colors">
                              <Upload className="h-3.5 w-3.5" />
                              {screensaverLogo?.dataUrl
                                ? t("settingsChurch.changeLogoBtn")
                                : t("settingsChurch.uploadLogoBtn")}
                            </span>
                          </label>
                          {screensaverLogo?.dataUrl && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs text-destructive hover:text-destructive"
                              onClick={() => {
                                setScreensaverLogo(null);
                                notifySuccess(
                                  t("settingsChurch.logoRemovedTitle"),
                                  t("settingsChurch.logoRemovedDesc")
                                );
                              }}
                            >
                              {t("settingsChurch.removeLogoBtn")}
                            </Button>
                          )}
                        </div>
                      </div>

                      {screensaverLogo?.dataUrl && (() => {
                        const activeVisibility = screensaverLogo.visibility ?? "screensaver";
                        const activeCounterPos = screensaverLogo.slideCounterPosition ?? "auto";
                        const logoCornerInLive =
                          activeVisibility === "always" &&
                          (screensaverLogo.position === "top-left" ||
                            screensaverLogo.position === "top-right" ||
                            screensaverLogo.position === "bottom-left" ||
                            screensaverLogo.position === "bottom-right")
                            ? screensaverLogo.position
                            : null;

                        return (
                          <div className="pt-3 border-t border-border/60 space-y-2.5">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground block">
                                  {t("settingsChurch.logoPositionLabel")}
                                </span>
                                <Select
                                  value={screensaverLogo.position}
                                  onValueChange={(val) => {
                                    const nextPos = val as
                                      | "none"
                                      | "center"
                                      | "top-left"
                                      | "top-right"
                                      | "bottom-left"
                                      | "bottom-right";
                                    const conflictsCounter =
                                      activeVisibility === "always" &&
                                      activeCounterPos !== "auto" &&
                                      activeCounterPos === nextPos;
                                    setScreensaverLogo({
                                      ...screensaverLogo,
                                      position: nextPos,
                                      slideCounterPosition: conflictsCounter
                                        ? "auto"
                                        : activeCounterPos,
                                    });
                                  }}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none" className="text-xs">
                                      {t("settingsChurch.logoPosNone")}
                                    </SelectItem>
                                    <SelectItem value="center" className="text-xs">
                                      {t("settingsChurch.logoPosCenter")}
                                    </SelectItem>
                                    <SelectItem value="top-left" className="text-xs">
                                      {t("settingsChurch.logoPosTopLeft")}
                                    </SelectItem>
                                    <SelectItem value="top-right" className="text-xs">
                                      {t("settingsChurch.logoPosTopRight")}
                                    </SelectItem>
                                    <SelectItem value="bottom-left" className="text-xs">
                                      {t("settingsChurch.logoPosBottomLeft")}
                                    </SelectItem>
                                    <SelectItem value="bottom-right" className="text-xs">
                                      {t("settingsChurch.logoPosBottomRight")}
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground block">
                                  {t("settingsChurch.logoVisibilityLabel")}
                                </span>
                                <Select
                                  disabled={screensaverLogo.position === "none"}
                                  value={activeVisibility}
                                  onValueChange={(val) => {
                                    const nextVis = val as "screensaver" | "always";
                                    const conflictsCounter =
                                      nextVis === "always" &&
                                      activeCounterPos !== "auto" &&
                                      activeCounterPos === screensaverLogo.position;
                                    setScreensaverLogo({
                                      ...screensaverLogo,
                                      visibility: nextVis,
                                      slideCounterPosition: conflictsCounter
                                        ? "auto"
                                        : activeCounterPos,
                                    });
                                  }}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="screensaver" className="text-xs">
                                      {t("settingsChurch.logoVisScreensaver")}
                                    </SelectItem>
                                    <SelectItem value="always" className="text-xs">
                                      {t("settingsChurch.logoVisAlways")}
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground block">
                                  {t("settingsChurch.slideCounterPosLabel")}
                                </span>
                                <Select
                                  value={activeCounterPos}
                                  onValueChange={(val) =>
                                    setScreensaverLogo({
                                      ...screensaverLogo,
                                      slideCounterPosition: val as
                                        | "auto"
                                        | "top-right"
                                        | "top-left"
                                        | "bottom-right"
                                        | "bottom-left",
                                    })
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="auto" className="text-xs">
                                      {t("settingsChurch.slideCounterPosAuto")}
                                    </SelectItem>
                                    <SelectItem
                                      value="top-right"
                                      disabled={logoCornerInLive === "top-right"}
                                      className="text-xs"
                                    >
                                      {t("settingsChurch.slideCounterPosTopRight")}
                                      {logoCornerInLive === "top-right"
                                        ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                        : ""}
                                    </SelectItem>
                                    <SelectItem
                                      value="top-left"
                                      disabled={logoCornerInLive === "top-left"}
                                      className="text-xs"
                                    >
                                      {t("settingsChurch.slideCounterPosTopLeft")}
                                      {logoCornerInLive === "top-left"
                                        ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                        : ""}
                                    </SelectItem>
                                    <SelectItem
                                      value="bottom-right"
                                      disabled={logoCornerInLive === "bottom-right"}
                                      className="text-xs"
                                    >
                                      {t("settingsChurch.slideCounterPosBottomRight")}
                                      {logoCornerInLive === "bottom-right"
                                        ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                        : ""}
                                    </SelectItem>
                                    <SelectItem
                                      value="bottom-left"
                                      disabled={logoCornerInLive === "bottom-left"}
                                      className="text-xs"
                                    >
                                      {t("settingsChurch.slideCounterPosBottomLeft")}
                                      {logoCornerInLive === "bottom-left"
                                        ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                        : ""}
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>

                            {screensaverLogo.position !== "none" && (
                              <div className="space-y-1.5 pt-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-medium text-muted-foreground">
                                    {t("settingsChurch.logoSizeLabel")}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono tabular-nums text-foreground">
                                      {screensaverLogo.size ?? 100}%
                                    </span>
                                    {(screensaverLogo.size ?? 100) !== 100 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setScreensaverLogo({
                                            ...screensaverLogo,
                                            size: 100,
                                          })
                                        }
                                        className="text-[10.5px] text-primary hover:underline"
                                      >
                                        {t("common.reset")}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <Slider
                                  min={40}
                                  max={200}
                                  step={5}
                                  value={[screensaverLogo.size ?? 100]}
                                  onValueChange={([val]) =>
                                    setScreensaverLogo({
                                      ...screensaverLogo,
                                      size: val,
                                    })
                                  }
                                  aria-label={t("settingsChurch.logoSizeLabel")}
                                />
                              </div>
                            )}

                            <p className="text-[11px] text-muted-foreground">
                              {t("settingsChurch.logoCollisionHint")}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </section>
                </>
              )}

              {!isAdmin && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <CalendarClock className="h-3.5 w-3.5 text-primary" />
                        <span>{t("churchAdmin.overviewSchedulesCard")}</span>
                      </h3>
                      <Badge variant="secondary" className="tabular-nums">
                        {schedules.filter((s) => s.active).length}
                      </Badge>
                    </div>
                    {activeSchedulesByDay.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        {t("churchAdmin.overviewNoActiveSchedules")}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {activeSchedulesByDay.map(([dayIdx, items]) => (
                          <div
                            key={dayIdx}
                            className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 space-y-1"
                          >
                            <div className="text-[11px] font-bold">{dayNames[dayIdx]}</div>
                            {items.map((it) => (
                              <div
                                key={it.uuid}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="truncate">{it.title}</span>
                                <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                                  {it.startTime}
                                  {it.endTime ? ` - ${it.endTime}` : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        <span>{t("churchAdmin.overviewMinistriesCard")}</span>
                      </h3>
                      <Badge variant="secondary" className="tabular-nums">
                        {ministries.filter((m) => m.active).length}
                      </Badge>
                    </div>
                    {ministries.filter((m) => m.active).length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        {t("churchAdmin.emptyMinistriesTitle")}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {ministries
                          .filter((m) => m.active)
                          .slice(0, 8)
                          .map((m) => (
                            <div
                              key={m.uuid}
                              className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-semibold truncate">
                                    {m.name}
                                  </span>
                                  <Badge variant="outline" className="text-[9.5px] px-1.5 py-0">
                                    {m.kind === "group"
                                      ? t("churchAdmin.kindGroup")
                                      : t("churchAdmin.kindMinistry")}
                                  </Badge>
                                </div>
                                {m.leaders.length > 0 && (
                                  <div className="text-[10.5px] text-muted-foreground truncate">
                                    {m.leaders.map((l) => formatPersonFullName(l)).join(", ")}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SCHEDULES & PROMOTIONAL POSTER */}
          {activeTab === "schedules" && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(380px,40%,500px)] gap-2 overflow-hidden">
              {/* Left: Weekly Schedule Table (same standard format as Tags & Ministries) */}
              <div className="min-h-0 flex flex-col overflow-hidden">
                <div className="px-5 py-3 flex items-center justify-between gap-3 shrink-0 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                    <h3 className="text-xs font-bold truncate">
                      {t("churchAdmin.schedulesTitle")}
                    </h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                      {filteredSchedules.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isAdmin && (
                      <RoundIconButton
                        type="button"
                        size="sm"
                        active={showScheduleTrash}
                        tone={showScheduleTrash ? "amber" : "default"}
                        title={
                          showScheduleTrash
                            ? t("churchAdmin.viewActiveTooltip")
                            : t("churchAdmin.viewTrashTooltip")
                        }
                        aria-label={
                          showScheduleTrash
                            ? t("churchAdmin.viewActiveTooltip")
                            : t("churchAdmin.viewTrashTooltip")
                        }
                        onClick={() => {
                          setShowScheduleTrash((prev) => !prev);
                          setSchedulePage(1);
                        }}
                      >
                        <History className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    )}

                    <div className="relative w-52 sm:w-60 shrink-0">
                      <Input
                        ref={scheduleSearchRef}
                        data-global-search="true"
                        leftIcon={<Search />}
                        rightAddon={
                          !scheduleSearch ? (
                            <InputGroupAddon align="inline-end">
                              <ShortcutKbd combo={focusSearchShortcut} />
                            </InputGroupAddon>
                          ) : undefined
                        }
                        groupClassName="w-full rounded-full"
                        value={scheduleSearch}
                        onChange={(e) => {
                          setScheduleSearch(e.target.value);
                          setSchedulePage(1);
                        }}
                        onKeyDown={handleScheduleSearchKeyDown}
                        placeholder={t("churchAdmin.searchSchedulesPlaceholder")}
                      />
                      {scheduleSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleSearch("");
                            setSchedulePage(1);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                          aria-label={t("hymnalExtra.clearBtn")}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isAdmin && (
                      <Button size="sm" onClick={openCreateSchedule}>
                        <Plus className="h-3.5 w-3.5" />
                        {t("churchAdmin.addScheduleBtn")}
                      </Button>
                    )}
                  </div>
                </div>

                {/* Rounded Table Container (exact Catalog/Tags format) */}
                <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                    {/* Table Header */}
                    <div
                      className={`surface-table-header grid items-center shrink-0 ${
                        isAdmin
                          ? "grid-cols-[minmax(130px,0.9fr)_minmax(150px,1.3fr)_120px_72px]"
                          : "grid-cols-[minmax(140px,0.9fr)_minmax(170px,1.3fr)_100px]"
                      }`}
                    >
                      <div>{t("churchAdmin.colDayTime")}</div>
                      <div>{t("churchAdmin.colActivity")}</div>
                      <div className="text-center">{t("churchAdmin.colStatus")}</div>
                      {isAdmin && <div className="text-right">{t("churchAdmin.colActions")}</div>}
                    </div>

                    {/* Table Body */}
                    <div
                      ref={schedulesTableRef}
                      className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60"
                    >
                      {paginatedSchedules.length === 0 ? (
                        <div className="h-full flex items-center justify-center p-6">
                          <EmptyState
                            compact
                            icon={
                              scheduleSearch.trim() ? (
                                <SearchX className="h-5 w-5" />
                              ) : (
                                <CalendarClock className="h-5 w-5" />
                              )
                            }
                            title={
                              scheduleSearch.trim()
                                ? t("planner.noMatchesTitle")
                                : t("churchAdmin.emptySchedulesTitle")
                            }
                            description={
                              scheduleSearch.trim()
                                ? t("planner.noMatchesDesc")
                                : t("churchAdmin.emptySchedulesDesc")
                            }
                            action={
                              scheduleSearch.trim() ? (
                                <Button
                                  size="sm"
                                  variant="outlinePrimary"
                                  onClick={() => {
                                    setScheduleSearch("");
                                    setSchedulePage(1);
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  {t("hymnalExtra.clearFiltersBtn")}
                                </Button>
                              ) : isAdmin ? (
                                <Button
                                  size="sm"
                                  variant="outlinePrimary"
                                  onClick={openCreateSchedule}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {t("churchAdmin.addScheduleBtn")}
                                </Button>
                              ) : undefined
                            }
                          />
                        </div>
                      ) : (
                        paginatedSchedules.map((sc) => (
                          <div
                            key={sc.uuid}
                            data-schedule-item="true"
                            tabIndex={0}
                            onKeyDown={(e) =>
                              handleScheduleItemKeyDown(
                                e,
                                isAdmin ? () => openEditSchedule(sc) : undefined
                              )
                            }
                            className={`grid items-center px-5 py-3 hover:bg-accent/40 focus:bg-accent/50 focus:outline-none transition-colors ${
                              isAdmin
                                ? "grid-cols-[minmax(130px,0.9fr)_minmax(150px,1.3fr)_120px_72px]"
                                : "grid-cols-[minmax(140px,0.9fr)_minmax(170px,1.3fr)_100px]"
                            }`}
                          >
                            {/* DAY / TIME */}
                            <div className="min-w-0 pr-3 space-y-1">
                              <div className="text-xs font-bold truncate">
                                {dayNames[sc.dayOfWeek]}
                              </div>
                              <div className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>
                                  {sc.startTime}
                                  {sc.endTime ? ` - ${sc.endTime}` : ""}
                                </span>
                              </div>
                            </div>

                            {/* ACTIVITY */}
                            <div className="min-w-0 pr-3 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-xs font-semibold truncate ${
                                    !sc.active ? "text-muted-foreground line-through" : ""
                                  }`}
                                >
                                  {sc.title}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0 text-[10px] font-semibold border shrink-0 ${getScheduleTypeBadgeClass(
                                    sc.eventType
                                  )}`}
                                >
                                  {eventTypeLabel(sc.eventType)}
                                </span>
                              </div>
                              {(sc.spaceName || sc.location || sc.description) && (
                                <div className="text-[10.5px] text-muted-foreground truncate">
                                  {[sc.spaceName || sc.location, sc.description]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              )}
                            </div>

                            {/* STATUS */}
                            <div className="flex items-center justify-center gap-2">
                              {isAdmin && (
                                <Switch
                                  checked={sc.active}
                                  onCheckedChange={(checked) =>
                                    void handleToggleScheduleActive(sc, checked)
                                  }
                                  aria-label={sc.title}
                                />
                              )}
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                                  sc.active
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : "bg-muted text-muted-foreground border-border"
                                }`}
                              >
                                {sc.active ? t("common.active") : t("common.inactive")}
                              </span>
                            </div>

                            {/* ACTIONS */}
                            {isAdmin && (
                              <div className="flex items-center justify-end gap-1">
                                {showScheduleTrash ? (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-primary hover:text-primary"
                                    title={t("churchAdmin.restoreBtn")}
                                    aria-label={t("churchAdmin.restoreBtn")}
                                    onClick={async () => {
                                      try {
                                        await api.restoreChurchSchedule(sc.uuid);
                                        await Promise.all([loadAll(), loadScheduleTrash()]);
                                        notifySuccess(t("churchAdmin.restoredTitle"), sc.title);
                                      } catch (err) {
                                        showErrorDialog(t("churchAdmin.restoreError"), err);
                                      }
                                    }}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </Button>
                                ) : (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                      title={t("common.edit")}
                                      aria-label={t("common.edit")}
                                      onClick={() => openEditSchedule(sc)}
                                    >
                                      <SquarePen className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                      title={t("common.delete")}
                                      aria-label={t("common.delete")}
                                      onClick={() => void handleDeleteSchedule(sc)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {/* Pagination Footer */}
                    <div className="border-t border-border/60 bg-muted/15 shrink-0">
                      <TablePagination
                        totalItems={filteredSchedules.length}
                        page={schedulePage}
                        pageSize={schedulePageSize}
                        autoPageSize={scheduleAutoPageSize}
                        isAutoPageSize={isScheduleAutoPageSize}
                        onResetAutoPageSize={() => setScheduleManualPageSize(null)}
                        onPageChange={setSchedulePage}
                        onPageSizeChange={(next) => setScheduleManualPageSize(next)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Floating Promotional Poster Pane (surface-side-pane standard) */}
              <div className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane p-4 gap-3">
                <div
                  ref={posterHeaderRef}
                  className="flex items-center justify-between gap-2 shrink-0 min-w-0"
                >
                  <div
                    ref={posterHeaderLeftRef}
                    className="flex items-center gap-1.5 min-w-0 flex-1"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-xs font-bold truncate">
                      {t("churchAdmin.posterPreviewTitle")}
                    </span>
                  </div>

                  {collapsePosterActions ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <RoundIconButton
                          size="sm"
                          disabled={exportingPoster}
                          aria-label={t("hymnalExtra.optionsTitle")}
                          title={t("hymnalExtra.optionsTitle")}
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem
                          disabled={exportingPoster}
                          onSelect={() => void handlePrintPoster()}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>{t("churchAdmin.printBtn")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={exportingPoster}
                          onSelect={() => void handleExportPosterPng()}
                        >
                          <ImageDown className="h-3.5 w-3.5" />
                          <span>{t("churchAdmin.exportPngBtn")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={exportingPoster}
                          onSelect={() => void handleExportPosterPdf()}
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>{t("churchAdmin.exportPdfBtn")}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            disabled={exportingPoster}
                            onClick={() => void handlePrintPoster()}
                            aria-label={t("churchAdmin.printBtn")}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </TooltipTrigger>
                        <TooltipContent>{t("churchAdmin.printBtn")}</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            disabled={exportingPoster}
                            onClick={() => void handleExportPosterPng()}
                            aria-label={t("churchAdmin.exportPngBtn")}
                          >
                            <ImageDown className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </TooltipTrigger>
                        <TooltipContent>{t("churchAdmin.exportPngBtn")}</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            active
                            tone="primary"
                            disabled={exportingPoster}
                            onClick={() => void handleExportPosterPdf()}
                            aria-label={t("churchAdmin.exportPdfBtn")}
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </TooltipTrigger>
                        <TooltipContent>{t("churchAdmin.exportPdfBtn")}</TooltipContent>
                      </Tooltip>
                    </div>
                  )}
                </div>

                {/* Scrollable fixed-paper-size preview viewport (inset so scrollbar stays clear of rounded corners) */}
                <div className="flex-1 min-h-[140px] rounded-xl bg-black/15 overflow-hidden p-1.5 flex">
                  <div className="flex-1 min-h-0 overflow-auto p-2.5">
                    <div
                      className="mx-auto shrink-0"
                      style={{
                        width:
                          posterPaperSize === "a5"
                            ? 267
                            : posterPaperSize === "letter"
                              ? 390
                              : 378,
                        height:
                          posterPaperSize === "a5"
                            ? 378
                            : posterPaperSize === "letter"
                              ? 505
                              : 535,
                      }}
                    >
                      <div
                        className="relative rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between p-5 select-none"
                        style={{
                          width: posterPaperSize === "letter" ? 390 : 378,
                          height: posterPaperSize === "letter" ? 505 : 535,
                          transform: posterPaperSize === "a5" ? "scale(0.7071)" : undefined,
                          transformOrigin: "top left",
                          background: `linear-gradient(135deg, ${activePreset.bgStops[0]}, ${activePreset.bgStops[1]})`,
                          color: isPosterLight ? "#0f172a" : "#ffffff",
                        }}
                      >
                  {posterBgUrl && (
                    <>
                      <img
                        src={posterBgUrl}
                        alt=""
                        className={`absolute inset-0 w-full h-full ${
                          posterBgFit === "contain"
                            ? "object-contain"
                            : posterBgFit === "fill"
                              ? "object-fill"
                              : "object-cover"
                        }`}
                      />
                      <div
                        className="absolute inset-0"
                        style={{ backgroundColor: `rgba(8, 12, 24, ${posterOverlay})` }}
                      />
                    </>
                  )}

                  {/* Decorative inner frame */}
                  <div
                    className="relative z-10 flex-1 rounded-xl border p-4 flex flex-col justify-between gap-3 overflow-hidden"
                    style={{
                      borderColor: isPosterLight
                        ? "rgba(15, 23, 42, 0.14)"
                        : "rgba(255, 255, 255, 0.18)",
                    }}
                  >
                    {/* Header: Logo + Church Name + Denomination */}
                    <div className="text-center space-y-1">
                      {posterShowLogo && screensaverLogo?.dataUrl && (
                        <img
                          src={screensaverLogo.dataUrl}
                          alt={t("settingsChurch.logoAlt")}
                          className="h-10 w-10 mx-auto object-contain mb-1"
                        />
                      )}
                      <div className="text-sm font-extrabold tracking-tight leading-tight">
                        {church?.name || t("nav.church")}
                      </div>
                      {posterShowDenomination && resolvedDenomination && (
                        <div
                          className="text-[9.5px] font-bold uppercase tracking-widest"
                          style={{ color: activePreset.accent }}
                        >
                          {resolvedDenomination}
                        </div>
                      )}
                      <div
                        className="h-0.5 w-10 mx-auto rounded-full my-1.5"
                        style={{ backgroundColor: activePreset.accent }}
                      />
                      <div className="text-[11px] font-extrabold uppercase tracking-wider">
                        {t("churchAdmin.posterHeading")}
                      </div>
                    </div>

                    {/* Schedules body */}
                    <div className="flex-1 overflow-hidden space-y-1.5">
                      {activeSchedulesByDay.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-[10px] opacity-70 text-center">
                          {t("churchAdmin.emptySchedulesTitle")}
                        </div>
                      ) : (
                        activeSchedulesByDay.map(([dayIdx, items]) => (
                          <div
                            key={dayIdx}
                            className="rounded-lg px-2.5 py-1.5 border space-y-1"
                            style={{
                              backgroundColor: isPosterLight
                                ? "rgba(255,255,255,0.8)"
                                : "rgba(15,23,42,0.55)",
                              borderColor: isPosterLight
                                ? "rgba(15,23,42,0.1)"
                                : "rgba(255,255,255,0.15)",
                            }}
                          >
                            <div
                              className="text-[9px] font-extrabold uppercase tracking-wider"
                              style={{ color: activePreset.accent }}
                            >
                              {dayNames[dayIdx]}
                            </div>
                            {items.map((it) => (
                              <div
                                key={it.uuid}
                                className="flex items-baseline justify-between gap-2 text-[10px]"
                              >
                                <span className="font-bold truncate">{it.title}</span>
                                <span className="tabular-nums opacity-85 shrink-0 font-mono text-[9.5px]">
                                  {it.startTime}
                                  {it.endTime ? `-${it.endTime}` : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        ))
                      )}
                    </div>

                    {/* Optional description / verse (below schedules, above footer) */}
                    {posterDescription.trim() && (
                      <div className="text-center px-2 pt-1">
                        <p className="text-[9.5px] italic leading-snug opacity-90 whitespace-pre-line line-clamp-4">
                          {posterDescription.trim()}
                        </p>
                      </div>
                    )}

                    {/* Footer */}
                    <div className="text-center space-y-0.5 text-[9.5px] opacity-85 pt-1">
                      {posterShowAddress && church?.address && (
                        <div className="font-semibold truncate">{church.address}</div>
                      )}
                      {posterShowPastor && church?.pastor && (
                        <div className="truncate opacity-80">
                          {t("settingsChurch.pastorLabel")}: {church.pastor}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                </div>
                </div>
                </div>

                {/* Background & Appearance Controls (multiple collapsible sections like StylesWorkspace) */}
                <div className="shrink-0 max-h-[55%] overflow-y-auto text-xs pr-0.5">
                  <Accordion type="multiple" defaultValue={[]} className="space-y-2">
                    <AccordionItem value="format-bg">
                      <AccordionTrigger>
                        <Palette className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>{t("churchAdmin.posterFormatBgSection")}</span>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold">
                            {t("churchAdmin.posterPaperSizeLabel")}
                          </span>
                          <div className="inline-flex rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px]">
                            <button
                              type="button"
                              onClick={() => setPosterPaperSize("a4")}
                              className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors ${
                                posterPaperSize === "a4"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {t("churchAdmin.paperA4")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPosterPaperSize("letter")}
                              className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors ${
                                posterPaperSize === "letter"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {t("churchAdmin.paperLetter")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPosterPaperSize("a5")}
                              className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors ${
                                posterPaperSize === "a5"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {t("churchAdmin.paperA5")}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold block">
                            {t("churchAdmin.posterBgLabel")}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {POSTER_PRESETS.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setPosterPresetId(p.id);
                                  setPosterBgUrl(null);
                                }}
                                className={`h-7 w-7 rounded-full border-2 transition-transform ${
                                  !posterBgUrl && posterPresetId === p.id
                                    ? "border-primary scale-110 shadow-sm"
                                    : "border-border/70 hover:scale-105"
                                }`}
                                style={{
                                  background: `linear-gradient(135deg, ${p.bgStops[0]}, ${p.bgStops[1]})`,
                                }}
                                aria-label={p.id}
                              />
                            ))}

                            <label className="inline-flex ml-auto">
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (!file) return;
                                  const reader = new FileReader();
                                  reader.onload = () => {
                                    if (typeof reader.result === "string") {
                                      setPosterBgUrl(reader.result);
                                    }
                                  };
                                  reader.readAsDataURL(file);
                                }}
                              />
                              <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-border/80 bg-muted/40 hover:bg-accent text-[11px] font-medium cursor-pointer transition-colors">
                                <ImageIcon className="h-3 w-3" />
                                {t("churchAdmin.chooseBgImageBtn")}
                              </span>
                            </label>

                            {posterBgUrl && (
                              <RoundIconButton
                                size="sm"
                                className="h-7 w-7"
                                onClick={() => setPosterBgUrl(null)}
                                title={t("hymnalExtra.clearBtn")}
                                aria-label={t("hymnalExtra.clearBtn")}
                              >
                                <X className="h-3 w-3" />
                              </RoundIconButton>
                            )}
                          </div>
                        </div>

                        {posterBgUrl && (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[11px] font-semibold">
                                {t("churchAdmin.posterBgFitLabel")}
                              </span>
                              <div className="inline-flex rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px]">
                                {(
                                  [
                                    { id: "cover", label: t("churchAdmin.bgFitCover") },
                                    { id: "contain", label: t("churchAdmin.bgFitContain") },
                                    { id: "fill", label: t("churchAdmin.bgFitFill") },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setPosterBgFit(opt.id)}
                                    className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                                      posterBgFit === opt.id
                                        ? "bg-primary text-primary-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-muted-foreground">
                                  {t("churchAdmin.posterOverlayLabel")}
                                </span>
                                <span className="font-mono tabular-nums">
                                  {Math.round(posterOverlay * 100)}%
                                </span>
                              </div>
                              <Slider
                                min={10}
                                max={85}
                                step={5}
                                value={[Math.round(posterOverlay * 100)]}
                                onValueChange={([v]) => setPosterOverlay(v / 100)}
                              />
                            </div>
                          </div>
                        )}
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="content">
                      <AccordionTrigger>
                        <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>{t("churchAdmin.posterContentSection")}</span>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-3">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold block">
                            {t("churchAdmin.posterDescLabel")}
                          </span>
                          <Textarea
                            rows={2}
                            maxLength={240}
                            value={posterDescription}
                            onChange={(e) => setPosterDescription(e.target.value)}
                            placeholder={t("churchAdmin.posterDescPlaceholder")}
                            className="text-xs min-h-[50px] resize-none bg-background/80"
                          />
                        </label>

                        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                            <Switch
                              checked={posterShowLogo}
                              onCheckedChange={setPosterShowLogo}
                            />
                            <span className="truncate">{t("churchAdmin.showLogoToggle")}</span>
                          </label>
                          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                            <Switch
                              checked={posterShowDenomination}
                              onCheckedChange={setPosterShowDenomination}
                            />
                            <span className="truncate">
                              {t("churchAdmin.showDenominationToggle")}
                            </span>
                          </label>
                          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                            <Switch
                              checked={posterShowAddress}
                              onCheckedChange={setPosterShowAddress}
                            />
                            <span className="truncate">{t("churchAdmin.showAddressToggle")}</span>
                          </label>
                          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                            <Switch
                              checked={posterShowPastor}
                              onCheckedChange={setPosterShowPastor}
                            />
                            <span className="truncate">{t("churchAdmin.showPastorToggle")}</span>
                          </label>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MINISTRIES (Table on left + Floating Create Pane on right for Admin) */}
          {activeTab === "ministries" && (
            <div
              className={`flex-1 min-h-0 grid gap-2 overflow-hidden ${
                isAdmin
                  ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,34%,430px)]"
                  : "grid-cols-1"
              }`}
            >
              {/* Left: Header + Right-aligned Search + Rounded Table Card + Full Pagination */}
              <div className="min-h-0 flex flex-col overflow-hidden">
                <div className="px-5 py-3 flex items-center justify-between gap-3 shrink-0 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="h-4 w-4 text-primary shrink-0" />
                    <h3 className="text-xs font-bold truncate">
                      {t("churchAdmin.tabMinistries")}
                    </h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                      {filteredMinistries.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isAdmin && (
                      <RoundIconButton
                        type="button"
                        size="sm"
                        active={showMinistryTrash}
                        tone={showMinistryTrash ? "amber" : "default"}
                        title={
                          showMinistryTrash
                            ? t("churchAdmin.viewActiveTooltip")
                            : t("churchAdmin.viewTrashTooltip")
                        }
                        aria-label={
                          showMinistryTrash
                            ? t("churchAdmin.viewActiveTooltip")
                            : t("churchAdmin.viewTrashTooltip")
                        }
                        onClick={() => {
                          setShowMinistryTrash((prev) => !prev);
                          setMinistryPage(1);
                        }}
                      >
                        <History className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    )}

                    <div className="relative w-56 sm:w-64 shrink-0">
                    <Input
                      ref={ministrySearchRef}
                      data-global-search="true"
                      leftIcon={<Search />}
                      rightAddon={
                        !ministrySearch ? (
                          <InputGroupAddon align="inline-end">
                            <ShortcutKbd combo={focusSearchShortcut} />
                          </InputGroupAddon>
                        ) : undefined
                      }
                      groupClassName="w-full rounded-full"
                      value={ministrySearch}
                      onChange={(e) => {
                        setMinistrySearch(e.target.value);
                        setMinistryPage(1);
                      }}
                      onKeyDown={handleMinistrySearchKeyDown}
                      placeholder={t("churchAdmin.searchMinistriesPlaceholder")}
                    />
                    {ministrySearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setMinistrySearch("");
                          setMinistryPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                        aria-label={t("hymnalExtra.clearBtn")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    </div>
                  </div>
                </div>

                {/* Rounded Table Container (exact Catalog/Tags format) */}
                <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                  {/* Table Header */}
                  <div
                    className={`surface-table-header grid items-center shrink-0 ${
                      isAdmin
                        ? "grid-cols-[minmax(140px,1.2fr)_minmax(130px,1fr)_minmax(130px,1fr)_120px_72px]"
                        : "grid-cols-[minmax(160px,1.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_100px]"
                    }`}
                  >
                    <div>{t("churchAdmin.colMinistry")}</div>
                    <div>{t("churchAdmin.ministryLeaderCaption")}</div>
                    <div>{t("churchAdmin.ministrySchedulesCaption")}</div>
                    <div className="text-center">{t("churchAdmin.colStatus")}</div>
                    {isAdmin && <div className="text-right">{t("churchAdmin.colActions")}</div>}
                  </div>

                  {/* Table Body */}
                  <div
                    ref={ministriesGridRef}
                    className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60"
                  >
                    {paginatedMinistries.length === 0 ? (
                      <div className="h-full flex items-center justify-center p-6">
                        <EmptyState
                          compact
                          icon={
                            ministrySearch.trim() ? (
                              <SearchX className="h-5 w-5" />
                            ) : (
                              <Users className="h-5 w-5" />
                            )
                          }
                          title={
                            ministrySearch.trim()
                              ? t("planner.noMatchesTitle")
                              : t("churchAdmin.emptyMinistriesTitle")
                          }
                          description={
                            ministrySearch.trim()
                              ? t("planner.noMatchesDesc")
                              : t("churchAdmin.emptyMinistriesDesc")
                          }
                          action={
                            ministrySearch.trim() ? (
                              <Button
                                size="sm"
                                variant="outlinePrimary"
                                onClick={() => {
                                  setMinistrySearch("");
                                  setMinistryPage(1);
                                }}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {t("hymnalExtra.clearFiltersBtn")}
                              </Button>
                            ) : undefined
                          }
                        />
                      </div>
                    ) : (
                      paginatedMinistries.map((m) => {
                        const accent = getMinistryAccent(m.name);
                        const slots = m.schedules ?? [];
                        const leaders = m.leaders ?? [];
                        const members = m.members ?? [];
                        return (
                          <div
                            key={m.uuid}
                            data-ministry-item="true"
                            tabIndex={0}
                            onKeyDown={(e) =>
                              handleMinistryItemKeyDown(
                                e,
                                isAdmin ? () => openEditMinistry(m) : undefined
                              )
                            }
                            className={`grid items-center px-5 py-3 hover:bg-accent/40 focus:bg-accent/50 focus:outline-none transition-colors ${
                              isAdmin
                                ? "grid-cols-[minmax(140px,1.2fr)_minmax(130px,1fr)_minmax(130px,1fr)_120px_72px]"
                                : "grid-cols-[minmax(160px,1.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_100px]"
                            }`}
                          >
                            {/* NAME + TYPE + DESCRIPTION */}
                            <div className="min-w-0 pr-3 flex items-center gap-2.5">
                              <div
                                className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 ${accent.badge}`}
                              >
                                <Users className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`text-xs font-semibold truncate ${
                                      !m.active ? "text-muted-foreground line-through" : ""
                                    }`}
                                  >
                                    {m.name}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-full px-1.5 py-0 text-[9.5px] font-semibold border shrink-0 ${
                                      m.kind === "group"
                                        ? "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30"
                                        : "bg-primary/12 text-primary border-primary/25"
                                    }`}
                                  >
                                    {m.kind === "group"
                                      ? t("churchAdmin.kindGroup")
                                      : t("churchAdmin.kindMinistry")}
                                  </span>
                                  {m.isMissionary && (
                                    <span className="inline-flex items-center rounded-full px-1.5 py-0 text-[9.5px] font-semibold border bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shrink-0">
                                      {t("churchAdmin.badgeMissionary")}
                                    </span>
                                  )}
                                  {m.scope === "external" && (
                                    <span className="inline-flex items-center rounded-full px-1.5 py-0 text-[9.5px] font-semibold border bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30 shrink-0">
                                      {t("churchAdmin.badgeExternal")}
                                    </span>
                                  )}
                                </div>
                                {m.description && (
                                  <div className="text-[10.5px] text-muted-foreground truncate">
                                    {m.description}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* LEADERS & MEMBERS */}
                            <div className="min-w-0 pr-2">
                              {leaders.length === 0 && members.length === 0 ? (
                                <span className="text-[11px] text-muted-foreground italic">
                                  {t("planner.unassigned")}
                                </span>
                              ) : (
                                (() => {
                                  const visibleLeaders = leaders.slice(0, 2);
                                  const visibleMembers =
                                    visibleLeaders.length === 0 ? members.slice(0, 2) : [];
                                  const shownCount =
                                    visibleLeaders.length + visibleMembers.length;
                                  const totalPeople = leaders.length + members.length;
                                  const remainingCount = totalPeople - shownCount;

                                  return (
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {visibleLeaders.map((l: MinistryPersonRef) => {
                                        const full = formatPersonFullName(l);
                                        return (
                                          <span
                                            key={l.uuid}
                                            className="inline-flex items-center rounded-full bg-primary/12 text-primary border border-primary/25 px-2 py-0.5 text-[10px] font-medium max-w-[130px] truncate"
                                            title={full}
                                          >
                                            <span className="truncate">{full}</span>
                                          </span>
                                        );
                                      })}
                                      {visibleMembers.map((p: MinistryPersonRef) => {
                                        const full = formatPersonFullName(p);
                                        return (
                                          <span
                                            key={p.uuid}
                                            className="inline-flex items-center rounded-full bg-muted/70 text-foreground border border-border/70 px-2 py-0.5 text-[10px] font-medium max-w-[130px] truncate"
                                            title={full}
                                          >
                                            <span className="truncate">{full}</span>
                                          </span>
                                        );
                                      })}
                                      {remainingCount > 0 && (
                                        <Tooltip delayDuration={120}>
                                          <TooltipTrigger asChild>
                                            <button
                                              type="button"
                                              onClick={(e) => e.stopPropagation()}
                                              className="inline-flex items-center rounded-full bg-muted hover:bg-accent text-foreground border border-border/80 px-2 py-0.5 text-[10px] font-semibold tabular-nums transition-colors cursor-default shrink-0"
                                            >
                                              +{remainingCount}
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent
                                            side="bottom"
                                            align="start"
                                            className="w-64 p-3 space-y-2.5"
                                          >
                                            {leaders.length > 0 && (
                                              <div className="space-y-1">
                                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-primary">
                                                  <span>
                                                    {t("churchAdmin.ministryLeadersShort")}
                                                  </span>
                                                  <span className="tabular-nums">
                                                    {leaders.length}
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                                                  {leaders.map((l) => (
                                                    <span
                                                      key={l.uuid}
                                                      className="inline-flex items-center rounded-full bg-primary/12 text-primary border border-primary/25 px-2 py-0.5 text-[10.5px] font-medium"
                                                    >
                                                      {formatPersonFullName(l)}
                                                    </span>
                                                  ))}
                                                </div>
                                              </div>
                                            )}
                                            {members.length > 0 && (
                                              <div className="space-y-1">
                                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                                  <span>
                                                    {t("churchAdmin.ministryMembersShort")}
                                                  </span>
                                                  <span className="tabular-nums">
                                                    {members.length}
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                                                  {members.map((p) => (
                                                    <span
                                                      key={p.uuid}
                                                      className="inline-flex items-center rounded-full bg-muted/70 text-foreground border border-border/70 px-2 py-0.5 text-[10.5px] font-medium"
                                                    >
                                                      {formatPersonFullName(p)}
                                                    </span>
                                                  ))}
                                                </div>
                                              </div>
                                            )}
                                          </TooltipContent>
                                        </Tooltip>
                                      )}
                                    </div>
                                  );
                                })()
                              )}
                            </div>

                            {/* SCHEDULES */}
                            <div className="min-w-0 pr-2 flex flex-wrap gap-1">
                              {slots.length === 0 ? (
                                <span className="text-[11px] text-muted-foreground">—</span>
                              ) : (
                                slots.map((slot) => {
                                  const dayStr =
                                    slot.dayOfWeek !== null && slot.dayOfWeek !== undefined
                                      ? dayNames[slot.dayOfWeek] ?? ""
                                      : "";
                                  const dateStr = slot.date
                                    ? formatShortIsoDate(slot.date, locale)
                                    : "";
                                  const timeStr = slot.startTime
                                    ? slot.endTime
                                      ? `${slot.startTime}-${slot.endTime}`
                                      : slot.startTime
                                    : slot.endTime || "";
                                  const summary = [dayStr, dateStr, timeStr, slot.note]
                                    .filter(Boolean)
                                    .join(" · ");
                                  return (
                                    <span
                                      key={slot.uuid}
                                      className="inline-flex items-center gap-1 rounded-full bg-muted/60 border border-border/60 px-2 py-0.5 text-[10.5px] text-foreground max-w-full truncate"
                                      title={summary}
                                    >
                                      <Clock className="h-2.5 w-2.5 text-primary shrink-0" />
                                      <span className="truncate">{summary}</span>
                                    </span>
                                  );
                                })
                              )}
                            </div>

                            {/* STATUS */}
                            <div className="flex items-center justify-center gap-2">
                              {isAdmin && (
                                <Switch
                                  checked={m.active}
                                  onCheckedChange={(checked) =>
                                    void handleToggleMinistryActive(m, checked)
                                  }
                                  aria-label={m.name}
                                />
                              )}
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                                  m.active
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : "bg-muted text-muted-foreground border-border"
                                }`}
                              >
                                {m.active ? t("common.active") : t("common.inactive")}
                              </span>
                            </div>

                            {/* ACTIONS */}
                            {isAdmin && (
                              <div className="flex items-center justify-end gap-1">
                                {showMinistryTrash ? (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-primary hover:text-primary"
                                    title={t("churchAdmin.restoreBtn")}
                                    aria-label={t("churchAdmin.restoreBtn")}
                                    onClick={async () => {
                                      try {
                                        await api.restoreChurchMinistry(m.uuid);
                                        await Promise.all([loadAll(), loadMinistryTrash()]);
                                        notifySuccess(t("churchAdmin.restoredTitle"), m.name);
                                      } catch (err) {
                                        showErrorDialog(t("churchAdmin.restoreError"), err);
                                      }
                                    }}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </Button>
                                ) : (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                      title={t("common.edit")}
                                      aria-label={t("common.edit")}
                                      onClick={() => openEditMinistry(m)}
                                    >
                                      <SquarePen className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                      title={t("common.delete")}
                                      aria-label={t("common.delete")}
                                      onClick={() => void handleDeleteMinistry(m)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Pagination Footer */}
                  <div className="border-t border-border/60 bg-muted/15 shrink-0">
                    <TablePagination
                      totalItems={filteredMinistries.length}
                      page={ministryPage}
                      pageSize={ministryPageSize}
                      autoPageSize={ministryAutoPageSize}
                      isAutoPageSize={isMinistryAutoPageSize}
                      onResetAutoPageSize={() => setMinistryManualPageSize(null)}
                      onPageChange={setMinistryPage}
                      onPageSizeChange={(next) => setMinistryManualPageSize(next)}
                    />
                  </div>
                  </div>
                </div>
              </div>

              {/* Right: Floating Create Ministry Pane (Admin only, surface-side-pane standard) */}
              {isAdmin && (
                <div className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane p-4 gap-3">
                  <div className="flex items-center gap-2 shrink-0">
                    <Plus className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold truncate">
                        {t("churchAdmin.createMinistryTitle")}
                      </h3>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {t("churchAdmin.ministryModalDesc")}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleCreateMinistry}
                    className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3"
                  >
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1.5">
                          <Label>{t("churchAdmin.ministryKindLabel")}</Label>
                          <Select
                            value={newMinKind}
                            onValueChange={(v) => setNewMinKind(v as ChurchMinistryKind)}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ministry" className="text-xs">
                                {t("churchAdmin.kindMinistry")}
                              </SelectItem>
                              <SelectItem value="group" className="text-xs">
                                {t("churchAdmin.kindGroup")}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label>{t("churchAdmin.ministryScopeLabel")}</Label>
                          <Select
                            value={newMinScope}
                            onValueChange={(v) => setNewMinScope(v as ChurchMinistryScope)}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="church" className="text-xs">
                                {t("churchAdmin.scopeChurch")}
                              </SelectItem>
                              <SelectItem value="external" className="text-xs">
                                {t("churchAdmin.scopeExternal")}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <label className="flex items-center justify-between gap-2 rounded-xl bg-background/40 px-3 py-2 text-xs cursor-pointer">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Globe className="h-3.5 w-3.5 text-primary" />
                          {t("churchAdmin.ministryIsMissionaryLabel")}
                        </span>
                        <Switch
                          checked={newMinIsMissionary}
                          onCheckedChange={setNewMinIsMissionary}
                        />
                      </label>

                      <div className="space-y-1.5">
                        <Label htmlFor="new-min-name">
                          {t("churchAdmin.ministryNameLabel")}
                        </Label>
                        <Input
                          id="new-min-name"
                          maxLength={100}
                          value={newMinName}
                          onChange={(e) => setNewMinName(e.target.value)}
                          placeholder={t("churchAdmin.ministryNamePlaceholder")}
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label>{t("churchAdmin.ministryLeaderLabel")}</Label>
                        <PersonMultiPicker
                          people={people}
                          selectedUuids={newMinLeaderUuids}
                          onChange={(next) => {
                            setNewMinLeaderUuids(next);
                            const leaderSet = new Set(next);
                            setNewMinMemberUuids((prev) => prev.filter((id) => !leaderSet.has(id)));
                          }}
                          placeholder={t("churchAdmin.ministryAddLeaderPlaceholder")}
                          emptyHint={t("churchAdmin.ministryNoLeadersHint")}
                          chipTone="leader"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label>{t("churchAdmin.ministryMembersLabel")}</Label>
                        <PersonMultiPicker
                          people={people}
                          selectedUuids={newMinMemberUuids}
                          excludedUuids={newMinLeaderUuids}
                          onChange={setNewMinMemberUuids}
                          placeholder={t("churchAdmin.ministryAddMemberPlaceholder")}
                          emptyHint={t("churchAdmin.ministryNoMembersHint")}
                          chipTone="member"
                        />
                      </div>

                      {/* Optional Date & Time Schedule Slots (max 7) */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-semibold">
                            {t("churchAdmin.ministryScheduleLabel")}{" "}
                            <span className="text-[10.5px] font-normal text-muted-foreground tabular-nums">
                              ({newMinSchedules.length}/{MAX_MINISTRY_SCHEDULES})
                            </span>
                          </Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            disabled={newMinSchedules.length >= MAX_MINISTRY_SCHEDULES}
                            onClick={() =>
                              setNewMinSchedules((prev) => {
                                if (prev.length >= MAX_MINISTRY_SCHEDULES) return prev;
                                return [
                                  ...prev,
                                  {
                                    tempId: `nms-${Date.now()}-${prev.length}`,
                                    dayOfWeek: "",
                                    date: "",
                                    startTime: "",
                                    endTime: "",
                                    note: "",
                                  },
                                ];
                              })
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t("churchAdmin.ministryAddScheduleBtn")}
                          </Button>
                        </div>

                        {newMinSchedules.length === 0 ? (
                          <div className="rounded-xl bg-background/40 px-3 py-2 text-[11px] text-muted-foreground">
                            {t("churchAdmin.ministryNoSchedulesHint")}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {newMinSchedules.map((slot, idx) => (
                              <div
                                key={slot.tempId}
                                className="rounded-xl bg-background/50 p-2.5 space-y-2"
                              >
                                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 items-end">
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-muted-foreground block">
                                      {t("churchAdmin.dayLabel")}
                                    </span>
                                    <Select
                                      value={slot.dayOfWeek || "__none__"}
                                      onValueChange={(val) =>
                                        setNewMinSchedules((prev) =>
                                          prev.map((s, i) =>
                                            i === idx
                                              ? {
                                                  ...s,
                                                  dayOfWeek: val === "__none__" ? "" : val,
                                                }
                                              : s
                                          )
                                        )
                                      }
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="__none__" className="text-xs">
                                          {t("churchAdmin.ministryDayNone")}
                                        </SelectItem>
                                        {dayNames.map((dn, dIdx) => (
                                          <SelectItem
                                            key={dIdx}
                                            value={String(dIdx)}
                                            className="text-xs"
                                          >
                                            {dn}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-muted-foreground block">
                                      {t("churchAdmin.ministryDateOptionalLabel")}
                                    </span>
                                    <Input
                                      type="date"
                                      value={slot.date}
                                      onChange={(e) =>
                                        setNewMinSchedules((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, date: e.target.value } : s
                                          )
                                        )
                                      }
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                                    onClick={() =>
                                      setNewMinSchedules((prev) =>
                                        prev.filter((_, i) => i !== idx)
                                      )
                                    }
                                    aria-label={t("common.delete")}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-muted-foreground block">
                                      {t("planner.startTimeLabel")}
                                    </span>
                                    <Input
                                      type="time"
                                      value={slot.startTime}
                                      onChange={(e) =>
                                        setNewMinSchedules((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, startTime: e.target.value } : s
                                          )
                                        )
                                      }
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-muted-foreground block">
                                      {t("planner.endTimeLabel")}
                                    </span>
                                    <Input
                                      type="time"
                                      value={slot.endTime}
                                      onChange={(e) =>
                                        setNewMinSchedules((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, endTime: e.target.value } : s
                                          )
                                        )
                                      }
                                    />
                                  </div>
                                </div>
                                <Input
                                  maxLength={100}
                                  value={slot.note}
                                  onChange={(e) =>
                                    setNewMinSchedules((prev) =>
                                      prev.map((s, i) =>
                                        i === idx ? { ...s, note: e.target.value } : s
                                      )
                                    )
                                  }
                                  placeholder={t("churchAdmin.ministrySlotNotePlaceholder")}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="new-min-desc">
                          {t("churchAdmin.ministryDescLabel")}
                        </Label>
                        <Textarea
                          id="new-min-desc"
                          rows={2}
                          maxLength={500}
                          value={newMinDesc}
                          onChange={(e) => setNewMinDesc(e.target.value)}
                          placeholder={t("churchAdmin.ministryDescPlaceholder")}
                        />
                      </div>

                      <label className="flex items-center justify-between gap-2 rounded-xl bg-background/40 px-3 py-2 text-xs cursor-pointer">
                        <span>{t("common.active")}</span>
                        <Switch checked={newMinActive} onCheckedChange={setNewMinActive} />
                      </label>
                    </div>

                    <Button
                      type="submit"
                      size="sm"
                      className="w-full shrink-0"
                      disabled={creatingMinistry || !newMinName.trim()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {creatingMinistry ? t("common.saving") : t("churchAdmin.createMinistryBtn")}
                    </Button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SPACES */}
          {activeTab === "spaces" && (
            <SpacesTabPanel isAdmin={isAdmin} spaces={spaces} onReload={loadAll} />
          )}

          {/* TAB 5: MISSIONS */}
          {activeTab === "missions" && (
            <MissionsTabPanel
              isAdmin={isAdmin}
              churchName={church?.name || t("nav.church")}
              people={people}
              ministries={ministries}
              donations={missionDonations}
              onReload={loadAll}
            />
          )}

          {/* TAB 5: PEOPLE (ADMIN ONLY) */}
          {activeTab === "people" && isAdmin && (
            <PeopleSectionPanel embedded onPeopleChanged={() => void loadAll()} />
          )}

          {/* TAB 5: USERS (ADMIN ONLY) */}
          {activeTab === "users" && isAdmin && (
            <UsersSectionPanel embedded onUsersChanged={() => void loadAll()} />
          )}

          {/* TAB 6: SECURITY (ADMIN ONLY) */}
          {activeTab === "security" && isAdmin && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Secret Recovery Code */}
              <section className="rounded-xl border border-border/70 bg-muted/20 p-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{t("settingsChurch.recoveryTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {t("settingsChurch.recoveryDesc")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRegenAdminPass("");
                      setGeneratedRecoveryCode(null);
                      setRegenRecoveryOpen(true);
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t("settingsChurch.regenBtn")}
                  </Button>
                </div>
              </section>
            </div>
          )}
        </Card>

        {/* Schedule Create/Edit Modal */}
        <Dialog open={scheduleModalOpen} onOpenChange={setScheduleModalOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editingScheduleUuid
                  ? t("churchAdmin.editScheduleTitle")
                  : t("churchAdmin.createScheduleTitle")}
              </DialogTitle>
              <DialogDescription>{t("churchAdmin.scheduleModalDesc")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveSchedule} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("churchAdmin.dayLabel")}</Label>
                  <Select value={schedDay} onValueChange={setSchedDay}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {dayNames.map((name, idx) => (
                        <SelectItem key={idx} value={String(idx)} className="text-xs">
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("planner.typeLabel")}</Label>
                  <Select value={schedType} onValueChange={setSchedType}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SCHEDULE_EVENT_TYPES.map((et) => (
                        <SelectItem key={et} value={et} className="text-xs">
                          {eventTypeLabel(et)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-start">{t("planner.startTimeLabel")}</Label>
                  <Input
                    id="sched-start"
                    type="time"
                    value={schedStart}
                    onChange={(e) => setSchedStart(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sched-end">{t("planner.endTimeLabel")}</Label>
                  <Input
                    id="sched-end"
                    type="time"
                    value={schedEnd}
                    onChange={(e) => setSchedEnd(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-title">{t("churchAdmin.scheduleTitleLabel")}</Label>
                <Input
                  id="sched-title"
                  maxLength={120}
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  placeholder={t("churchAdmin.scheduleTitlePlaceholder")}
                  required
                />
              </div>

              {spaces.some((sp) => sp.active || sp.uuid === schedSpaceUuid) && (
                <div className="space-y-1.5">
                  <Label htmlFor="sched-space">{t("churchAdmin.schedSpaceLabel")}</Label>
                  <Select value={schedSpaceUuid} onValueChange={setSchedSpaceUuid}>
                    <SelectTrigger id="sched-space" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__" className="text-xs">
                        {t("churchAdmin.schedSpaceNoneOption")}
                      </SelectItem>
                      {spaces
                        .filter((sp) => sp.active || sp.uuid === schedSpaceUuid)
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

              {schedSpaceUuid === "__none__" && (
                <div className="space-y-1.5">
                  <Label htmlFor="sched-loc">{t("churchAdmin.scheduleLocationLabel")}</Label>
                  <Input
                    id="sched-loc"
                    maxLength={160}
                    value={schedLocation}
                    onChange={(e) => setSchedLocation(e.target.value)}
                    placeholder={t("planner.addressPlaceholder")}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="sched-desc">{t("churchAdmin.scheduleDescLabel")}</Label>
                <Textarea
                  id="sched-desc"
                  rows={2}
                  maxLength={400}
                  value={schedDesc}
                  onChange={(e) => setSchedDesc(e.target.value)}
                  placeholder={t("churchAdmin.scheduleDescPlaceholder")}
                />
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs cursor-pointer">
                <span>{t("churchAdmin.showInPosterLabel")}</span>
                <Switch checked={schedActive} onCheckedChange={setSchedActive} />
              </label>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setScheduleModalOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={savingSchedule || !schedTitle.trim()}>
                  <Save className="h-3.5 w-3.5" />
                  {savingSchedule ? t("common.saving") : t("common.save")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Ministry Edit Modal (edit-only) */}
        <Dialog open={ministryModalOpen} onOpenChange={setMinistryModalOpen}>
          <DialogContent className="max-w-xl max-h-[88vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>{t("churchAdmin.editMinistryTitle")}</DialogTitle>
              <DialogDescription>{t("churchAdmin.ministryModalDesc")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveMinistry} className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("churchAdmin.ministryKindLabel")}</Label>
                  <Select
                    value={minKind}
                    onValueChange={(v) => setMinKind(v as ChurchMinistryKind)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ministry" className="text-xs">
                        {t("churchAdmin.kindMinistry")}
                      </SelectItem>
                      <SelectItem value="group" className="text-xs">
                        {t("churchAdmin.kindGroup")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t("churchAdmin.ministryScopeLabel")}</Label>
                  <Select
                    value={minScope}
                    onValueChange={(v) => setMinScope(v as ChurchMinistryScope)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="church" className="text-xs">
                        {t("churchAdmin.scopeChurch")}
                      </SelectItem>
                      <SelectItem value="external" className="text-xs">
                        {t("churchAdmin.scopeExternal")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="min-name">{t("churchAdmin.ministryNameLabel")}</Label>
                  <Input
                    id="min-name"
                    maxLength={100}
                    value={minName}
                    onChange={(e) => setMinName(e.target.value)}
                    placeholder={t("churchAdmin.ministryNamePlaceholder")}
                    required
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs cursor-pointer">
                <span className="flex items-center gap-1.5 font-medium">
                  <Globe className="h-3.5 w-3.5 text-primary" />
                  {t("churchAdmin.ministryIsMissionaryLabel")}
                </span>
                <Switch checked={minIsMissionary} onCheckedChange={setMinIsMissionary} />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("churchAdmin.ministryLeaderLabel")}</Label>
                  <PersonMultiPicker
                    people={people}
                    selectedUuids={minLeaderUuids}
                    onChange={(next) => {
                      setMinLeaderUuids(next);
                      const leaderSet = new Set(next);
                      setMinMemberUuids((prev) => prev.filter((id) => !leaderSet.has(id)));
                    }}
                    placeholder={t("churchAdmin.ministryAddLeaderPlaceholder")}
                    emptyHint={t("churchAdmin.ministryNoLeadersHint")}
                    chipTone="leader"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t("churchAdmin.ministryMembersLabel")}</Label>
                  <PersonMultiPicker
                    people={people}
                    selectedUuids={minMemberUuids}
                    excludedUuids={minLeaderUuids}
                    onChange={setMinMemberUuids}
                    placeholder={t("churchAdmin.ministryAddMemberPlaceholder")}
                    emptyHint={t("churchAdmin.ministryNoMembersHint")}
                    chipTone="member"
                  />
                </div>
              </div>

              {/* Dynamic Optional Date & Time Schedule Slots (max 7) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    {t("churchAdmin.ministryScheduleLabel")}{" "}
                    <span className="text-[10.5px] font-normal text-muted-foreground tabular-nums">
                      ({minSchedules.length}/{MAX_MINISTRY_SCHEDULES})
                    </span>
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={minSchedules.length >= MAX_MINISTRY_SCHEDULES}
                    onClick={() =>
                      setMinSchedules((prev) => {
                        if (prev.length >= MAX_MINISTRY_SCHEDULES) return prev;
                        return [
                          ...prev,
                          {
                            tempId: `ms-${Date.now()}-${prev.length}`,
                            dayOfWeek: "",
                            date: "",
                            startTime: "",
                            endTime: "",
                            note: "",
                          },
                        ];
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("churchAdmin.ministryAddScheduleBtn")}
                  </Button>
                </div>

                {minSchedules.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-3 py-2.5 text-[11px] text-muted-foreground">
                    {t("churchAdmin.ministryNoSchedulesHint")}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {minSchedules.map((slot, idx) => (
                      <div
                        key={slot.tempId}
                        className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                          <div className="space-y-1">
                            <span className="text-[10.5px] text-muted-foreground font-medium block">
                              {t("churchAdmin.dayLabel")}
                            </span>
                            <Select
                              value={slot.dayOfWeek || "__none__"}
                              onValueChange={(val) =>
                                setMinSchedules((prev) =>
                                  prev.map((s, i) =>
                                    i === idx
                                      ? { ...s, dayOfWeek: val === "__none__" ? "" : val }
                                      : s
                                  )
                                )
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__" className="text-xs">
                                  {t("churchAdmin.ministryDayNone")}
                                </SelectItem>
                                {dayNames.map((dn, dIdx) => (
                                  <SelectItem key={dIdx} value={String(dIdx)} className="text-xs">
                                    {dn}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <span className="text-[10.5px] text-muted-foreground font-medium block">
                              {t("churchAdmin.ministryDateOptionalLabel")}
                            </span>
                            <Input
                              type="date"
                              value={slot.date}
                              onChange={(e) =>
                                setMinSchedules((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, date: e.target.value } : s
                                  )
                                )
                              }
                            />
                          </div>

                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                            onClick={() =>
                              setMinSchedules((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={t("common.delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-[120px_120px_1fr] gap-2 items-end">
                          <div className="space-y-1">
                            <span className="text-[10.5px] text-muted-foreground font-medium block">
                              {t("planner.startTimeLabel")}
                            </span>
                            <Input
                              type="time"
                              value={slot.startTime}
                              onChange={(e) =>
                                setMinSchedules((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, startTime: e.target.value } : s
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[10.5px] text-muted-foreground font-medium block">
                              {t("planner.endTimeLabel")}
                            </span>
                            <Input
                              type="time"
                              value={slot.endTime}
                              onChange={(e) =>
                                setMinSchedules((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, endTime: e.target.value } : s
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1 col-span-2 sm:col-span-1">
                            <span className="text-[10.5px] text-muted-foreground font-medium block">
                              {t("churchAdmin.scheduleLocationLabel")}
                            </span>
                            <Input
                              maxLength={100}
                              value={slot.note}
                              onChange={(e) =>
                                setMinSchedules((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, note: e.target.value } : s
                                  )
                                )
                              }
                              placeholder={t("churchAdmin.ministrySlotNotePlaceholder")}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="min-desc">{t("churchAdmin.ministryDescLabel")}</Label>
                <Textarea
                  id="min-desc"
                  rows={3}
                  maxLength={500}
                  value={minDesc}
                  onChange={(e) => setMinDesc(e.target.value)}
                  placeholder={t("churchAdmin.ministryDescPlaceholder")}
                />
              </div>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs cursor-pointer">
                <span>{t("common.active")}</span>
                <Switch checked={minActive} onCheckedChange={setMinActive} />
              </label>

              <DialogFooter className="pt-2 border-t border-border/60">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMinistryModalOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={savingMinistry || !minName.trim()}>
                  <Save className="h-3.5 w-3.5" />
                  {savingMinistry ? t("common.saving") : t("common.save")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Regenerate Recovery Code Modal (Admin only) */}
        <Dialog open={regenRecoveryOpen} onOpenChange={setRegenRecoveryOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{t("settingsExtra.regenModalTitle")}</DialogTitle>
              <DialogDescription>
                {generatedRecoveryCode
                  ? t("settingsExtra.regenModalDescGenerated")
                  : t("settingsExtra.regenModalDescPrompt")}
              </DialogDescription>
            </DialogHeader>
            {generatedRecoveryCode ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center space-y-2">
                  <div className="text-[11px] font-medium text-amber-500">
                    {t("settingsExtra.regenNewCodeLabel")}
                  </div>
                  <div className="font-mono text-lg font-bold tracking-widest select-all">
                    {generatedRecoveryCode}
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generatedRecoveryCode);
                        notifySuccess(
                          t("settingsExtra.regenCopiedTitle"),
                          t("settingsExtra.regenCopiedDesc")
                        );
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("settingsExtra.regenCopyBtn")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setRegenRecoveryOpen(false)}
                  >
                    {t("settingsExtra.regenSavedBtn")}
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <form onSubmit={handleRegenerateRecoveryCode} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="regen-admin-pass">
                    {t("settingsExtra.regenAdminPassLabel")}
                  </Label>
                  <Input
                    id="regen-admin-pass"
                    type="password"
                    value={regenAdminPass}
                    onChange={(e) => setRegenAdminPass(e.target.value)}
                    placeholder={t("settingsExtra.regenAdminPassPlaceholder")}
                    required
                    autoFocus
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRegenRecoveryOpen(false)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={regeneratingRecovery || !regenAdminPass}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {regeneratingRecovery
                      ? t("settingsExtra.regenGenerating")
                      : t("settingsExtra.regenSubmitBtn")}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </PageContainer>
    </div>
  );
};
