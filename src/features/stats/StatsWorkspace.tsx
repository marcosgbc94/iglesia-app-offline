import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Film,
  Globe,
  HardDrive,
  Layers,
  LayoutGrid,
  ListMusic,
  Loader2,
  Mic2,
  Music,
  Palette,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Tags,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { buildDailyActivityPdfBytes } from "@/lib/pdfReport";
import { toIntlLocale, useT } from "@/i18n";
import { formatBytes, formatSongTitle } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ActivityAreaChart, DonutChart, HorizontalBarChart } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ListSkeleton,
  StatsSkeleton,
  TableSkeleton,
  useDelayedLoading,
} from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CcliReport, DashboardStats, User } from "@/types/models";

interface DailyActivityData {
  userUuid: string;
  userDisplayName: string;
  totalSongsOpened: number;
  totalVersesOpened: number;
  days: { date: string; songsOpened: number; versesOpened: number }[];
}

interface DailyActivityDetailData {
  date: string;
  userUuid: string;
  songs: {
    referenceId: string;
    label: string;
    count: number;
    lastOpenedAt: string;
    extra?: string | null;
  }[];
  chapters: {
    referenceId: string;
    label: string;
    count: number;
    lastOpenedAt: string;
    extra?: string | null;
  }[];
}

function formatDateByLocale(
  rawDate: string,
  locale: string,
  options: Intl.DateTimeFormatOptions
): string {
  const intlLocale = toIntlLocale(locale);
  const m = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString(intlLocale, options);
    }
  }
  const parsed = Date.parse(rawDate);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toLocaleDateString(intlLocale, options);
  }
  return rawDate;
}

export const StatsWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const { activeUser, setActiveTab, setSelectedSongUuid, openBibleReading } = useAppStore();
  const isAdmin = activeUser?.role === "Administrator";
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const showInitialSkeleton = useDelayedLoading(loading && !stats, 120);
  const [activeSection, setActiveSection] = useState<
    "overview" | "charts" | "rankings" | "activity"
  >("overview");

  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedUserUuid, setSelectedUserUuid] = useState<string>(activeUser?.uuid ?? "");
  const [activityDays, setActivityDays] = useState<number>(14);
  const [dailyActivity, setDailyActivity] = useState<DailyActivityData | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [dayDetail, setDayDetail] = useState<DailyActivityDetailData | null>(null);
  const [loadingDayDetail, setLoadingDayDetail] = useState(false);
  const [exportingDayPdf, setExportingDayPdf] = useState(false);

  // CCLI License Report modal (Admin only)
  const [ccliOpen, setCcliOpen] = useState(false);
  const [ccliPreset, setCcliPreset] = useState<"30d" | "90d" | "6m" | "1y" | "all" | "custom">("90d");
  const [ccliStartDate, setCcliStartDate] = useState("");
  const [ccliEndDate, setCcliEndDate] = useState("");
  const [ccliExcludePd, setCcliExcludePd] = useState(true);
  const [ccliReport, setCcliReport] = useState<CcliReport | null>(null);
  const [loadingCcli, setLoadingCcli] = useState(false);
  const [exportingCcli, setExportingCcli] = useState(false);

  const computePresetRange = (preset: "30d" | "90d" | "6m" | "1y" | "all" | "custom") => {
    if (preset === "all") return { start: null, end: null };
    if (preset === "custom") {
      return { start: ccliStartDate || null, end: ccliEndDate || null };
    }
    const end = new Date();
    const start = new Date(end);
    if (preset === "30d") start.setDate(end.getDate() - 30);
    else if (preset === "90d") start.setDate(end.getDate() - 90);
    else if (preset === "6m") start.setMonth(end.getMonth() - 6);
    else if (preset === "1y") start.setFullYear(end.getFullYear() - 1);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    return { start: fmt(start), end: fmt(end) };
  };

  const loadCcliReport = async (
    preset = ccliPreset,
    excludePd = ccliExcludePd,
    customStart = ccliStartDate,
    customEnd = ccliEndDate
  ) => {
    if (!isAdmin) return;
    setLoadingCcli(true);
    try {
      const range =
        preset === "custom"
          ? { start: customStart || null, end: customEnd || null }
          : computePresetRange(preset);
      const data = await api.generateCcliReport(range.start, range.end, excludePd);
      setCcliReport(data);
    } catch (err) {
      showErrorDialog(t("statsExtra.ccliErrorLoad"), err);
    } finally {
      setLoadingCcli(false);
    }
  };

  useEffect(() => {
    if (ccliOpen && isAdmin) {
      void loadCcliReport(ccliPreset, ccliExcludePd, ccliStartDate, ccliEndDate);
    }
  }, [ccliOpen, ccliPreset, ccliExcludePd, ccliStartDate, ccliEndDate]);

  const handleExportCcliCsv = async () => {
    if (!ccliReport) return;
    setExportingCcli(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const outPath = await saveFileDialog({
        defaultPath: `reporte-ccli-${today}.csv`,
        filters: [{ name: t("statsExtra.ccliFilterName"), extensions: ["csv"] }],
      });
      if (typeof outPath !== "string" || !outPath) return;
      await writeTextFile(outPath, ccliReport.csvContent);
      notifySuccess(
        t("statsExtra.ccliExportSuccessTitle"),
        t("statsExtra.ccliExportSuccessDesc", {
          songs: ccliReport.totalSongs,
          usages: ccliReport.totalUsages,
        })
      );
      setCcliOpen(false);
    } catch (err) {
      showErrorDialog(t("statsExtra.ccliErrorExport"), err);
    } finally {
      setExportingCcli(false);
    }
  };

  useEffect(() => {
    if (activeUser?.uuid && !selectedUserUuid) {
      setSelectedUserUuid(activeUser.uuid);
    }
  }, [activeUser?.uuid, selectedUserUuid]);

  useEffect(() => {
    if (!isAdmin) return;
    void api
      .listAllUsers()
      .then((list) => setAllUsers(list.filter((u) => u.active)))
      .catch(() => {});
  }, [isAdmin]);

  const loadDailyActivity = async (targetUuid?: string, days = activityDays) => {
    try {
      const effectiveUuid = isAdmin ? targetUuid || activeUser?.uuid || null : null;
      const res = await api.getUserDailyActivity(effectiveUuid, days);
      setDailyActivity(res);
    } catch {
      // ignore
    }
  };

  const loadStats = async () => {
    setLoading(true);
    try {
      const [dashboard] = await Promise.all([
        api.getDashboardStats(),
        loadDailyActivity(selectedUserUuid, activityDays),
      ]);
      setStats(dashboard);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  useEffect(() => {
    void loadDailyActivity(selectedUserUuid, activityDays);
  }, [selectedUserUuid, activityDays, isAdmin]);

  useEffect(() => {
    if (!selectedDay) {
      setDayDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDayDetail(true);
    const effectiveUuid = isAdmin ? selectedUserUuid || activeUser?.uuid || null : null;
    void api
      .getUserDailyActivityDetail(selectedDay, effectiveUuid)
      .then((res) => {
        if (!cancelled) setDayDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDayDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDayDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDay, selectedUserUuid, isAdmin, activeUser?.uuid]);

  const openChapterInBible = (chapterRef: string, label: string) => {
    const parts = chapterRef.split(":");
    if (parts.length < 3) return;
    const bibleCode = parts[0];
    const bookIndex = Number(parts[1]);
    const chapter = Number(parts[2]);
    if (!Number.isFinite(bookIndex) || !Number.isFinite(chapter)) return;
    const cleanBookName = label.replace(/\s*\([^)]+\)\s*$/, "").replace(/\s+\d+$/, "").trim();
    openBibleReading({
      id: `stats-${bibleCode}-${bookIndex}-${chapter}`,
      label: label.replace(/\s*\([^)]+\)\s*$/, "").trim(),
      bibleCode,
      bookIndex,
      bookName: cleanBookName || null,
      chapter,
      selectedVerse: 1,
    });
    setActiveTab("bible");
  };

  const openSongInHymnal = (songUuid: string) => {
    setSelectedSongUuid(songUuid);
    setActiveTab("hymnal");
  };

  const handleExportDailyPdf = async () => {
    if (!selectedDay || !dayDetail) return;
    setExportingDayPdf(true);
    try {
      const formattedDate = formatDateByLocale(selectedDay, locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const outPath = await saveFileDialog({
        defaultPath: `actividad-${selectedDay}.pdf`,
        filters: [{ name: t("statsExtra.exportDayPdfFilter"), extensions: ["pdf"] }],
      });
      if (typeof outPath !== "string" || !outPath) return;

      const totalVerses = dayDetail.chapters.reduce((acc, ch) => acc + ch.count, 0);
      const bytes = buildDailyActivityPdfBytes({
        title: t("statsExtra.dayDetailTitle", { date: formattedDate }),
        subtitle: dailyActivity
          ? t("statsExtra.dayDetailDescUser", { name: dailyActivity.userDisplayName })
          : t("statsExtra.dayDetailDescFallback"),
        generatedLabel: t("statsExtra.exportDayPdfGenerated", {
          date: new Date().toLocaleDateString(toIntlLocale(locale), {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }),
        }),
        summarySongsLabel: t("statsExtra.exportDayPdfSummarySongs"),
        summarySongsCount: dayDetail.songs.length,
        summaryChaptersLabel: t("statsExtra.exportDayPdfSummaryChapters"),
        summaryChaptersCount: dayDetail.chapters.length,
        summaryVersesLabel: t("statsExtra.exportDayPdfSummaryVerses"),
        summaryVersesCount: totalVerses,
        songsSectionTitle: t("statsExtra.daySongsOpened"),
        songsEmptyText: t("statsExtra.daySongsEmpty"),
        chaptersSectionTitle: t("statsExtra.dayChaptersOpened"),
        chaptersEmptyText: t("statsExtra.dayChaptersEmpty"),
        pageLabel: (page, total) => t("statsExtra.exportDayPdfPage", { page, total }),
        songs: dayDetail.songs.map((s) => ({
          label: s.label,
          countLabel: s.count > 1 ? `${s.count}x` : "1x",
        })),
        chapters: dayDetail.chapters.map((ch) => ({
          label: ch.label,
          extra: ch.extra,
          countLabel: t("statsExtra.dayChapterVersesShort", { count: ch.count }),
        })),
      });

      await writeFile(outPath, bytes);
      notifySuccess(
        t("statsExtra.exportDayPdfSuccessTitle"),
        t("statsExtra.exportDayPdfSuccessDesc", { date: formattedDate })
      );
    } catch (err) {
      showErrorDialog(t("statsExtra.exportDayPdfError"), err);
    } finally {
      setExportingDayPdf(false);
    }
  };

  if (loading && !stats) {
    return (
      <PageContainer>
        {showInitialSkeleton ? <StatsSkeleton /> : <div className="h-full" />}
      </PageContainer>
    );
  }

  if (!stats) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title={t("statsExtra.noStatsTitle")}
        description={t("statsExtra.noStatsDesc")}
        action={
          <Button size="sm" variant="outline" onClick={() => void loadStats()}>
            {t("statsExtra.retry")}
          </Button>
        }
      />
    );
  }

  const isElevated = stats.draftSongs !== null && stats.draftSongs !== undefined;
  const maxViews = Math.max(1, ...stats.topSongs.map((s) => s.views));

  return (
    <div className="h-full w-full overflow-y-auto p-6 pb-24 bg-transparent">
      <PageContainer className="flex flex-col gap-5">
      <PageHeader
        icon={<BarChart3 className="h-5 w-5" />}
        title={t("stats.title")}
        subtitle={t("stats.subtitle")}
        action={
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCcliOpen(true)}
                title={t("statsExtra.exportCcliTooltip")}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
                {t("stats.exportCcli")}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => void loadStats()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {t("stats.refresh")}
            </Button>
          </div>
        }
      />

      {/* Underline Tab Bar */}
      <div
        role="tablist"
        aria-label={t("stats.title")}
        className="flex items-center gap-1 border-b border-border/80 overflow-x-auto"
      >
        {(
          [
            { id: "overview", label: t("statsExtra.tabOverview"), icon: LayoutGrid },
            { id: "charts", label: t("statsExtra.tabCharts"), icon: PieChart },
            { id: "rankings", label: t("statsExtra.tabRankings"), icon: TrendingUp },
            { id: "activity", label: t("statsExtra.tabActivity"), icon: CalendarDays },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSection(tab.id)}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-t-lg ${
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
              {isActive && (
                <span className="pointer-events-none absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Windows 10 Metro / Bento Live-Tile Mosaic */}
      {activeSection === "overview" && (
      <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 auto-rows-[98px] gap-3">
        {/* LARGE HERO TILE (2x2): Published Songs + Total Projections & Slides */}
        <div className="relative overflow-hidden col-span-2 row-span-2 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/25 via-primary/10 to-card p-5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Music className="pointer-events-none absolute -right-4 -bottom-4 h-32 w-32 text-primary opacity-[0.11]" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              {t("statsExtra.kpiPublishedSongs")}
            </span>
            <span className="h-8 w-8 rounded-xl bg-primary/20 text-primary ring-1 ring-primary/30 flex items-center justify-center shrink-0">
              <Music className="h-4 w-4" />
            </span>
          </div>
          <div className="relative z-10 my-auto">
            <div className="text-5xl font-black tracking-tight tabular-nums leading-none">
              {stats.totalSongs}
            </div>
            <div className="text-xs text-muted-foreground mt-1.5">
              {t("statsExtra.kpiPublishedSongsSub")}
            </div>
          </div>
          <div className="relative z-10 grid grid-cols-2 gap-2 pt-2.5 border-t border-primary/15">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground truncate flex items-center gap-1">
                <Eye className="h-3 w-3 text-primary shrink-0" />
                {t("statsExtra.kpiTotalViews")}
              </div>
              <div className="text-sm font-bold tabular-nums">{stats.totalViews}</div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground truncate flex items-center gap-1">
                <Layers className="h-3 w-3 text-indigo-400 shrink-0" />
                {t("statsExtra.kpiTotalSlides")}
              </div>
              <div className="text-sm font-bold tabular-nums">{stats.totalSlides}</div>
            </div>
          </div>
        </div>

        {/* WIDE TILE (2x1): Active Bibles */}
        <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/20 via-cyan-500/10 to-card p-4 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <BookOpen className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-cyan-500 opacity-[0.13]" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 truncate">
              {t("statsExtra.kpiBibles")}
            </span>
            <span className="rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 px-2 py-0.5 text-[10px] font-semibold tabular-nums shrink-0">
              {t("statsExtra.kpiBiblesSub", {
                pd: stats.publicDomainBibles,
                lic: stats.licensedBibles,
              })}
            </span>
          </div>
          <div className="relative z-10 text-3xl font-black tabular-nums leading-none">
            {stats.totalBibles}
          </div>
        </div>

        {/* SQUARE TILE (1x1): Song Types */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/20 via-violet-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Layers className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-violet-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 truncate">
            {t("statsExtra.kpiSongTypes")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalSongTypes}
          </div>
        </div>

        {/* SQUARE TILE (1x1): Authors */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Mic2 className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-emerald-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
            {t("statsExtra.kpiAuthors")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalAuthors}
          </div>
        </div>

        {/* SQUARE TILE (1x1): With Chords */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/20 via-teal-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Music className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-teal-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 truncate">
            {t("statsExtra.kpiWithChords")}
          </span>
          <div className="relative z-10">
            <div className="text-2xl font-black tabular-nums leading-none">
              {stats.songsWithChords}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              {t("statsExtra.songsCenterLabel")}
            </div>
          </div>
        </div>

        {/* SQUARE TILE (1x1): With Audio/Video */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/20 via-sky-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Film className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-sky-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 truncate">
            {t("statsExtra.kpiWithMedia")}
          </span>
          <div className="relative z-10">
            <div className="text-2xl font-black tabular-nums leading-none">
              {stats.songsWithMedia}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              {t("statsExtra.songsCenterLabel")}
            </div>
          </div>
        </div>

        {/* SQUARE TILE (1x1): Tags */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/20 via-amber-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Tags className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-amber-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 truncate">
            {t("statsExtra.kpiTags")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalTags}
          </div>
        </div>

        {/* SQUARE TILE (1x1): Alerts */}
        <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-500/20 via-orange-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Bell className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-orange-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 truncate">
            {t("statsExtra.kpiAlerts")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalAlerts}
          </div>
        </div>

        {/* ROW 3: Wide Mix/Notes + Favorites, Custom Themes, Languages/Genres, Media/Setlists */}
        <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/18 via-amber-500/8 to-card p-4 shadow-sm grid grid-cols-2 gap-3 items-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Star className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-yellow-500 opacity-[0.12]" />
          <div className="relative z-10 min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-yellow-600 dark:text-yellow-400 truncate flex items-center gap-1">
              <Star className="h-3 w-3 shrink-0" />
              {t("statsExtra.kpiFavorites")}
            </div>
            <div className="text-2xl font-black tabular-nums mt-1 leading-none">
              {stats.totalSongFavorites + stats.totalBibleFavorites}
            </div>
          </div>
          <div className="relative z-10 min-w-0 border-l border-border/60 pl-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 truncate flex items-center gap-1">
              <FileText className="h-3 w-3 shrink-0" />
              {t("statsExtra.kpiMixNotes")}
            </div>
            <div className="text-2xl font-black tabular-nums mt-1 leading-none">
              {stats.mixSongs} / {stats.noteSongs}
            </div>
          </div>
        </div>

        <div
          className={`relative overflow-hidden ${
            isElevated ? "col-span-1" : "col-span-2"
          } row-span-1 rounded-2xl border border-fuchsia-500/25 bg-gradient-to-br from-fuchsia-500/20 via-fuchsia-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}
        >
          <Palette className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-fuchsia-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-400 truncate">
            {t("statsExtra.kpiCustomStyles")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalCustomStyles}
          </div>
        </div>

        <div
          className={`relative overflow-hidden ${
            isElevated ? "col-span-1" : "col-span-2"
          } row-span-1 rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/20 via-indigo-500/10 to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}
        >
          <Globe className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-16 w-16 text-indigo-500 opacity-[0.13]" />
          <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
            {t("statsExtra.kpiLangGenres")}
          </span>
          <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
            {stats.totalLanguages} / {stats.totalGenres}
          </div>
        </div>

        {isElevated && (
          <>
            <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/20 via-blue-500/10 to-card p-4 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <HardDrive className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-sky-500 opacity-[0.13]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 truncate">
                {t("statsExtra.kpiMedia")}
              </span>
              <div className="relative z-10 text-2xl font-black tabular-nums leading-none truncate">
                {formatBytes(stats.totalLocalMediaBytes ?? 0)}
              </div>
            </div>

            {/* ROW 4 (Editor / Admin): Wide Setlists + Drafts, Hidden, Trash, Profiles */}
            <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/18 via-indigo-500/8 to-card p-4 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <ListMusic className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-primary opacity-[0.13]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-primary truncate">
                {t("statsExtra.kpiSetlists")}
              </span>
              <div className="relative z-10 text-3xl font-black tabular-nums leading-none">
                {stats.totalSetlists}
              </div>
            </div>

            <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/16 via-card to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <FileEdit className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-14 w-14 text-amber-500 opacity-[0.13]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 truncate">
                {t("statsExtra.kpiDrafts")}
              </span>
              <div className="relative z-10">
                <div className="text-2xl font-black tabular-nums leading-none">
                  {stats.draftSongs}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {t("statsExtra.songsCenterLabel")}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-border/80 bg-gradient-to-br from-muted/70 via-card to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <EyeOff className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-14 w-14 text-muted-foreground opacity-[0.15]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                {t("statsExtra.kpiHidden")}
              </span>
              <div className="relative z-10">
                <div className="text-2xl font-black tabular-nums leading-none">
                  {stats.hiddenSongs}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {t("statsExtra.songsCenterLabel")}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-destructive/25 bg-gradient-to-br from-destructive/16 via-card to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <Trash2 className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-14 w-14 text-destructive opacity-[0.13]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-destructive truncate">
                {t("statsExtra.kpiTrash")}
              </span>
              <div className="relative z-10">
                <div className="text-2xl font-black tabular-nums leading-none">
                  {stats.deletedSongs}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {t("statsExtra.songsCenterLabel")}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden col-span-1 row-span-1 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/16 via-card to-card p-3.5 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <Users className="pointer-events-none absolute -right-2.5 -bottom-2.5 h-14 w-14 text-emerald-500 opacity-[0.13]" />
              <span className="relative z-10 text-[10.5px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                {t("statsExtra.kpiProfiles")}
              </span>
              <div className="relative z-10 text-2xl font-black tabular-nums leading-none">
                {stats.totalUsers}
              </div>
            </div>
          </>
        )}

        {/* Church Community Tiles: Members/People + Services Held */}
        <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-card p-4 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <Users className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-emerald-500 opacity-[0.13]" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
              {t("statsExtra.kpiPeople")}
            </span>
            <span className="rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold tabular-nums shrink-0">
              {t("statsExtra.kpiPeopleSub", { count: stats.totalMinistries ?? 0 })}
            </span>
          </div>
          <div className="relative z-10 text-3xl font-black tabular-nums leading-none">
            {stats.totalPeople ?? 0}
          </div>
        </div>

        <div className="relative overflow-hidden col-span-2 row-span-1 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/20 via-amber-500/10 to-card p-4 shadow-sm flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CalendarDays className="pointer-events-none absolute -right-3 -bottom-3 h-20 w-20 text-rose-500 opacity-[0.13]" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 truncate">
              {t("statsExtra.kpiServicesHeld")}
            </span>
            <span className="rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 px-2 py-0.5 text-[10px] font-semibold shrink-0">
              {t("statsExtra.kpiServicesHeldSub")}
            </span>
          </div>
          <div className="relative z-10 text-3xl font-black tabular-nums leading-none">
            {stats.totalServicesHeld ?? 0}
          </div>
        </div>
      </section>
      )}

      {/* Charts Row: Donut Chart (Types) + Horizontal Bar Chart (Tones) */}
      {activeSection === "charts" && (
      <div className="space-y-5">
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-gradient rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartTypeDistTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartTypeCount", { count: stats.distributionByType.length })}
            </span>
          </div>
          <div className="p-5 flex-1 flex items-center">
            {stats.distributionByType.length === 0 ? (
              <EmptyState
                compact
                icon={<PieChart className="h-5 w-5" />}
                title={t("statsExtra.chartTypeEmptyTitle")}
                description={t("statsExtra.chartTypeEmptyDesc")}
              />
            ) : (
              <div className="w-full">
                <DonutChart
                  data={stats.distributionByType}
                  centerLabel={t("statsExtra.songsCenterLabel")}
                />
              </div>
            )}
          </div>
        </div>

        <div className="card-gradient rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartTopTonesTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartTopTonesBadge", { count: stats.topTones.length })}
            </span>
          </div>
          <div className="p-5 flex-1">
            {stats.topTones.length === 0 ? (
              <EmptyState
                compact
                icon={<BarChart3 className="h-5 w-5" />}
                title={t("statsExtra.chartTopTonesEmptyTitle")}
                description={t("statsExtra.chartTopTonesEmptyDesc")}
              />
            ) : (
              <HorizontalBarChart data={stats.topTones} />
            )}
          </div>
        </div>
      </section>

      {/* Charts Row 2: Languages Donut + Music Genres Horizontal Bar */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-gradient rounded-2xl border border-teal-500/20 bg-gradient-to-br from-teal-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartLangDistTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartLangCount", { count: stats.distributionByLanguage.length })}
            </span>
          </div>
          <div className="p-5 flex-1 flex items-center">
            {stats.distributionByLanguage.length === 0 ? (
              <EmptyState
                compact
                icon={<Globe className="h-5 w-5" />}
                title={t("statsExtra.chartLangEmptyTitle")}
                description={t("statsExtra.chartLangEmptyDesc")}
              />
            ) : (
              <div className="w-full">
                <DonutChart
                  data={stats.distributionByLanguage}
                  centerLabel={t("statsExtra.songsCenterLabel")}
                />
              </div>
            )}
          </div>
        </div>

        <div className="card-gradient rounded-2xl border border-fuchsia-500/20 bg-gradient-to-br from-fuchsia-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartGenreDistTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartGenreBadge", { count: stats.distributionByGenre.length })}
            </span>
          </div>
          <div className="p-5 flex-1">
            {stats.distributionByGenre.length === 0 ? (
              <EmptyState
                compact
                icon={<Sparkles className="h-5 w-5" />}
                title={t("statsExtra.chartGenreEmptyTitle")}
                description={t("statsExtra.chartGenreEmptyDesc")}
              />
            ) : (
              <HorizontalBarChart data={stats.distributionByGenre} />
            )}
          </div>
        </div>
      </section>

      {/* Charts Row 3: People by Ministry/Group + Services Held by Month */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-gradient rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartPeopleByMinistryTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartPeopleByMinistryBadge", {
                count: (stats.peopleByMinistry ?? []).length,
              })}
            </span>
          </div>
          <div className="p-5 flex-1">
            {(stats.peopleByMinistry ?? []).length === 0 ? (
              <EmptyState
                compact
                icon={<Users className="h-5 w-5" />}
                title={t("statsExtra.chartPeopleByMinistryEmptyTitle")}
                description={t("statsExtra.chartPeopleByMinistryEmptyDesc")}
              />
            ) : (
              <HorizontalBarChart data={stats.peopleByMinistry ?? []} />
            )}
          </div>
        </div>

        <div className="card-gradient rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.chartServicesByMonthTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {t("statsExtra.chartServicesByMonthBadge")}
            </span>
          </div>
          <div className="p-5 flex-1">
            {(stats.servicesByMonth ?? []).every((b) => b.count === 0) ? (
              <EmptyState
                compact
                icon={<CalendarDays className="h-5 w-5" />}
                title={t("statsExtra.chartServicesByMonthEmptyTitle")}
                description={t("statsExtra.chartServicesByMonthEmptyDesc")}
              />
            ) : (
              <HorizontalBarChart
                data={(stats.servicesByMonth ?? []).map((b) => ({
                  label: formatDateByLocale(`${b.label}-01`, locale, {
                    month: "short",
                    year: "numeric",
                  }),
                  count: b.count,
                }))}
              />
            )}
          </div>
        </div>
      </section>
      </div>
      )}

      {/* Rankings Row: Top 10 Projected + Recent Songs */}
      {activeSection === "rankings" && (
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-2">
        {/* Top 10 Projected */}
        <div className="card-gradient rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.topProjectedTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.topSongs.length}
            </span>
          </div>
          <div className="px-3 pb-3 pt-1 flex-1 flex flex-col">
            {stats.topSongs.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-6">
                <EmptyState
                  compact
                  icon={<TrendingUp className="h-5 w-5" />}
                  title={t("statsExtra.topProjectedEmptyTitle")}
                  description={t("statsExtra.topProjectedEmptyDesc")}
                />
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {stats.topSongs.map((song, idx) => {
                  const pct = Math.max(4, Math.round((song.views / maxViews) * 100));
                  const rankClass =
                    idx === 0
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30"
                      : idx === 1
                        ? "bg-slate-500/15 text-slate-600 dark:text-slate-300 ring-1 ring-slate-400/30"
                        : idx === 2
                          ? "bg-orange-500/15 text-orange-600 dark:text-orange-400 ring-1 ring-orange-500/30"
                          : "bg-muted/70 text-muted-foreground";
                  return (
                    <button
                      key={song.uuid}
                      type="button"
                      onClick={() => openSongInHymnal(song.uuid)}
                      className="w-full flex items-center gap-3 px-2.5 py-2.5 text-left hover:bg-accent/45 transition-colors group"
                    >
                      <span
                        className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0 ${rankClass}`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-xs font-semibold truncate group-hover:text-primary transition-colors">
                          {formatSongTitle(song.title)}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-foreground/[0.08] dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary/80 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0">
                        <Eye className="h-3 w-3 opacity-75" />
                        {song.views}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Songs */}
        <div className="card-gradient rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/[0.07] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">{t("statsExtra.recentSongsTitle")}</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.recentSongs.length}
            </span>
          </div>
          <div className="px-3 pb-3 pt-1 flex-1 flex flex-col">
            {stats.recentSongs.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-6">
                <EmptyState
                  compact
                  icon={<Clock className="h-5 w-5" />}
                  title={t("statsExtra.recentSongsEmptyTitle")}
                  description={t("statsExtra.recentSongsEmptyDesc")}
                />
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {stats.recentSongs.map((song) => (
                  <button
                    key={song.uuid}
                    type="button"
                    onClick={() => openSongInHymnal(song.uuid)}
                    className="w-full flex items-center gap-3 px-2.5 py-2.5 text-left hover:bg-accent/45 transition-colors group"
                  >
                    <span className="h-7 w-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/20 flex items-center justify-center shrink-0">
                      <Music className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-semibold truncate flex-1 min-w-0 group-hover:text-primary transition-colors">
                      {formatSongTitle(song.title)}
                    </span>
                    <span className="rounded-full bg-muted/60 px-2.5 py-0.5 text-[11px] text-muted-foreground tabular-nums shrink-0">
                      {formatDateByLocale(song.createdAt, locale, {
                        year: "numeric",
                        month: "2-digit",
                        day: "2-digit",
                      })}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {/* Daily User Activity: Songs & Bible Verses Opened */}
      {activeSection === "activity" && (
      <section className="card-gradient rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/[0.09] via-card to-card shadow-sm flex flex-col overflow-hidden">
        <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarDays className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                {t("statsExtra.dailyActivityTitle")}
              </h2>
              <p className="text-[11px] text-muted-foreground truncate">
                {dailyActivity
                  ? t("statsExtra.dailyActivityUser", { name: dailyActivity.userDisplayName })
                  : t("statsExtra.dailyActivityFallback")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {isAdmin && allUsers.length > 0 && (
              <Select
                value={selectedUserUuid || activeUser?.uuid || ""}
                onValueChange={(value) => setSelectedUserUuid(value)}
              >
                <SelectTrigger
                  aria-label={t("statsExtra.filterByUserAria")}
                  className="w-[220px] h-8 text-xs font-medium"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allUsers.map((u) => (
                    <SelectItem key={u.uuid} value={u.uuid}>
                      {u.displayName} ({u.username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div className="inline-flex items-center rounded-lg bg-muted p-0.5 border border-border/60">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setActivityDays(d)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                    activityDays === d
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("statsExtra.daysTab", { count: d })}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {dailyActivity ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                    <Music className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {t("statsExtra.legendSongsCount", {
                        count: dailyActivity.totalSongsOpened,
                      })}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                    <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                    <span>
                      {t("statsExtra.legendVersesCount", {
                        count: dailyActivity.totalVersesOpened,
                      })}
                    </span>
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {t("statsExtra.lastNDays", { count: activityDays })}
                </span>
              </div>

              <div className="pt-2 pb-1">
                <ActivityAreaChart
                  data={dailyActivity.days.map((point) => ({
                    key: point.date,
                    label: formatDateByLocale(point.date, locale, {
                      month: "2-digit",
                      day: "2-digit",
                    }),
                    tooltipDate: formatDateByLocale(point.date, locale, {
                      year: "numeric",
                      month: "2-digit",
                      day: "2-digit",
                    }),
                    songs: point.songsOpened,
                    verses: point.versesOpened,
                  }))}
                  songsLabel={t("dashboard.songsShort")}
                  versesLabel={t("dashboard.versesShort")}
                  height={188}
                  selectedKey={selectedDay}
                  onSelectDay={(point) => {
                    if (point.songs === 0 && point.verses === 0) return;
                    setSelectedDay((prev) => (prev === point.key ? null : point.key));
                  }}
                />
              </div>

              {/* Compact Daily Breakdown (only days with activity) */}
              {(() => {
                const activeDaysList = [...dailyActivity.days]
                  .reverse()
                  .filter((d) => d.songsOpened > 0 || d.versesOpened > 0);
                if (activeDaysList.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      {t("statsExtra.noActivityPeriod", { count: activityDays })}
                    </p>
                  );
                }
                return (
                  <div className="rounded-xl border border-border/70 divide-y divide-border/50 max-h-48 overflow-y-auto">
                    <div className="grid grid-cols-[1fr_110px_110px] px-4 py-1.5 bg-muted/50 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>{t("statsExtra.colDate")}</span>
                      <span className="text-right">{t("statsExtra.colSongs")}</span>
                      <span className="text-right">{t("statsExtra.colVerses")}</span>
                    </div>
                    {activeDaysList.map((row) => {
                      const isRowSelected = selectedDay === row.date;
                      return (
                        <button
                          key={row.date}
                          type="button"
                          onClick={() => setSelectedDay(row.date)}
                          className={`w-full grid grid-cols-[1fr_110px_110px] px-4 py-2 text-xs tabular-nums text-left transition-colors ${
                            isRowSelected
                              ? "bg-primary/15 font-semibold"
                              : "hover:bg-accent/40"
                          }`}
                        >
                          <span className="font-mono text-muted-foreground">
                            {formatDateByLocale(row.date, locale, {
                              year: "numeric",
                              month: "2-digit",
                              day: "2-digit",
                            })}
                          </span>
                          <span className="text-right font-semibold text-primary">
                            {row.songsOpened}
                          </span>
                          <span className="text-right font-semibold text-sky-500">
                            {row.versesOpened}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </>
          ) : (
            <div className="py-6 text-center text-xs text-muted-foreground">
              {t("statsExtra.loadingDailyActivity")}
            </div>
          )}
        </div>
      </section>
      )}

      {/* MODAL: Selected Day Detailed View (Songs & Bible Chapters Opened) */}
      <Dialog
        open={Boolean(selectedDay)}
        onOpenChange={(open) => {
          if (!open) setSelectedDay(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              {t("statsExtra.dayDetailTitle", {
                date: selectedDay
                  ? formatDateByLocale(selectedDay, locale, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })
                  : "",
              })}
            </DialogTitle>
            <DialogDescription>
              {dailyActivity
                ? t("statsExtra.dayDetailDescUser", { name: dailyActivity.userDisplayName })
                : t("statsExtra.dayDetailDescFallback")}
            </DialogDescription>
          </DialogHeader>

          {loadingDayDetail ? (
            <ListSkeleton rows={3} className="py-2" />
          ) : dayDetail ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Songs opened that day */}
              <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="px-3 py-2 border-b bg-muted/40 flex items-center justify-between text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5 text-primary" />
                    {t("statsExtra.daySongsOpened")}
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0 text-[10px] tabular-nums">
                    {dayDetail.songs.length}
                  </span>
                </div>
                <div className="divide-y divide-border/50 max-h-64 overflow-y-auto">
                  {dayDetail.songs.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                      {t("statsExtra.daySongsEmpty")}
                    </div>
                  ) : (
                    dayDetail.songs.map((s) => (
                      <button
                        key={s.referenceId}
                        type="button"
                        onClick={() => {
                          setSelectedDay(null);
                          openSongInHymnal(s.referenceId);
                        }}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-accent/40 transition-colors"
                      >
                        <span className="truncate font-medium">{s.label}</span>
                        <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">
                          {s.count > 1 ? `${s.count}x` : "1x"}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Bible chapters opened that day */}
              <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="px-3 py-2 border-b bg-muted/40 flex items-center justify-between text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                    {t("statsExtra.dayChaptersOpened")}
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0 text-[10px] tabular-nums">
                    {dayDetail.chapters.length}
                  </span>
                </div>
                <div className="divide-y divide-border/50 max-h-64 overflow-y-auto">
                  {dayDetail.chapters.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                      {t("statsExtra.dayChaptersEmpty")}
                    </div>
                  ) : (
                    dayDetail.chapters.map((ch) => (
                      <button
                        key={ch.referenceId}
                        type="button"
                        onClick={() => {
                          setSelectedDay(null);
                          openChapterInBible(ch.referenceId, ch.label);
                        }}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-accent/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{ch.label}</div>
                          {ch.extra && (
                            <div className="text-[10.5px] text-muted-foreground truncate">
                              {ch.extra}
                            </div>
                          )}
                        </div>
                        <span className="text-[10.5px] text-sky-500 font-semibold tabular-nums shrink-0">
                          {t("statsExtra.dayChapterVersesShort", { count: ch.count })}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            {dayDetail && (dayDetail.songs.length > 0 || dayDetail.chapters.length > 0) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingDayDetail || exportingDayPdf}
                onClick={() => void handleExportDailyPdf()}
              >
                {exportingDayPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5 text-primary" />
                )}
                {t("statsExtra.exportDayPdfBtn")}
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedDay(null)}>
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CCLI License Export Dialog (Admin only) */}
      {isAdmin && (
        <Dialog open={ccliOpen} onOpenChange={setCcliOpen}>
          <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {t("statsExtra.ccliModalTitle")}
                <Badge variant="outline" className="text-[10px]">
                  {t("statsExtra.ccliAdminBadge")}
                </Badge>
              </DialogTitle>
              <DialogDescription>{t("statsExtra.ccliModalDesc")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              {/* Church CCLI summary */}
              <div className="rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">
                    {t("statsExtra.ccliChurchLabel")}
                  </span>
                  <span className="font-semibold">
                    {ccliReport?.churchName || t("statsExtra.ccliDefaultChurchName")}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10.5px] text-muted-foreground block">
                    {t("statsExtra.ccliLicenseLabel")}
                  </span>
                  <span className="font-mono font-semibold">
                    {ccliReport?.churchCcliNumber || t("statsExtra.ccliLicenseMissing")}
                  </span>
                </div>
              </div>

              {/* Period presets */}
              <div className="space-y-2">
                <Label className="text-[11px]">{t("statsExtra.ccliPeriodLabel")}</Label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: "30d", label: t("statsExtra.ccliPreset30d") },
                      { id: "90d", label: t("statsExtra.ccliPreset90d") },
                      { id: "6m", label: t("statsExtra.ccliPreset6m") },
                      { id: "1y", label: t("statsExtra.ccliPreset1y") },
                      { id: "all", label: t("statsExtra.ccliPresetAll") },
                      { id: "custom", label: t("statsExtra.ccliPresetCustom") },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCcliPreset(p.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium border transition-colors ${
                        ccliPreset === p.id
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-background hover:bg-accent/60"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {ccliPreset === "custom" && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <Label className="text-[11px]">{t("statsExtra.ccliFromLabel")}</Label>
                      <Input
                        type="date"
                        value={ccliStartDate}
                        onChange={(e) => setCcliStartDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">{t("statsExtra.ccliToLabel")}</Label>
                      <Input
                        type="date"
                        value={ccliEndDate}
                        onChange={(e) => setCcliEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Exclude Public Domain toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3.5 py-2">
                <div>
                  <div className="font-medium">{t("statsExtra.ccliExcludePdTitle")}</div>
                  <p className="text-[11px] text-muted-foreground">
                    {t("statsExtra.ccliExcludePdDesc")}
                  </p>
                </div>
                <Switch
                  checked={ccliExcludePd}
                  onCheckedChange={setCcliExcludePd}
                  aria-label={t("statsExtra.ccliExcludePdTitle")}
                />
              </div>

              {/* Preview summary & table */}
              {loadingCcli ? (
                <TableSkeleton rows={4} cols={4} />
              ) : ccliReport ? (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("statsExtra.ccliSummarySongs")}
                      </div>
                      <div className="text-base font-bold tabular-nums">{ccliReport.totalSongs}</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("statsExtra.ccliSummaryUsages")}
                      </div>
                      <div className="text-base font-bold tabular-nums">{ccliReport.totalUsages}</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">
                        {t("statsExtra.ccliSummaryWithCcli")}
                      </div>
                      <div className="text-base font-bold tabular-nums">
                        {ccliReport.songsWithCcli} / {ccliReport.totalSongs}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-border/70">
                    {ccliReport.rows.length === 0 ? (
                      <div className="py-10 text-center text-muted-foreground">
                        {t("statsExtra.ccliEmptySongs")}
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-muted/80 backdrop-blur border-b border-border/70 text-[10px] uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2 px-3">{t("statsExtra.ccliColNumber")}</th>
                            <th className="py-2 px-3">{t("statsExtra.ccliColSong")}</th>
                            <th className="py-2 px-3">{t("statsExtra.ccliColAuthors")}</th>
                            <th className="py-2 px-3 text-right">{t("statsExtra.ccliColUses")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {ccliReport.rows.map((row) => (
                            <tr key={row.songUuid} className="hover:bg-accent/30">
                              <td className="py-1.5 px-3 font-mono text-muted-foreground whitespace-nowrap">
                                {row.ccliSong || "—"}
                              </td>
                              <td className="py-1.5 px-3 font-medium">
                                <div className="truncate max-w-[200px]">{row.title}</div>
                              </td>
                              <td className="py-1.5 px-3 text-muted-foreground">
                                <div className="truncate max-w-[160px]">{row.authors || "—"}</div>
                              </td>
                              <td className="py-1.5 px-3 text-right font-semibold tabular-nums">
                                {row.usagesInPeriod}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <DialogFooter className="pt-2 border-t border-border/60">
              <Button type="button" variant="ghost" onClick={() => setCcliOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                disabled={loadingCcli || exportingCcli || !ccliReport || ccliReport.rows.length === 0}
                onClick={() => void handleExportCcliCsv()}
              >
                {exportingCcli ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {t("statsExtra.ccliExportBtn")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      </PageContainer>
    </div>
  );
};
