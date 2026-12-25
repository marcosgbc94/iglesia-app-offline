import React, { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock,
  Download,
  EyeOff,
  FileEdit,
  FileSpreadsheet,
  HardDrive,
  Layers,
  ListMusic,
  Loader2,
  Mic2,
  Music,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Tags,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { formatBytes } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { StatCard } from "@/components/ui/stat-card";
import { DonutChart, HorizontalBarChart } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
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

export const StatsWorkspace: React.FC = () => {
  const { activeUser, setActiveTab, setSelectedSongUuid, openBibleReading } = useAppStore();
  const isAdmin = activeUser?.role === "Administrator";
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedUserUuid, setSelectedUserUuid] = useState<string>(activeUser?.uuid ?? "");
  const [activityDays, setActivityDays] = useState<number>(14);
  const [dailyActivity, setDailyActivity] = useState<DailyActivityData | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [dayDetail, setDayDetail] = useState<DailyActivityDetailData | null>(null);
  const [loadingDayDetail, setLoadingDayDetail] = useState(false);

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
      showErrorDialog("No se pudo generar el reporte CCLI", err);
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
        filters: [{ name: "Reporte CCLI (.csv)", extensions: ["csv"] }],
      });
      if (typeof outPath !== "string" || !outPath) return;
      await writeTextFile(outPath, ccliReport.csvContent);
      notifySuccess(
        "Reporte CCLI exportado",
        `Se exportaron ${ccliReport.totalSongs} canción(es) (${ccliReport.totalUsages} usos) en formato CSV.`
      );
      setCcliOpen(false);
    } catch (err) {
      showErrorDialog("Error al exportar reporte CCLI", err);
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

  if (loading && !stats) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
        Cargando estadísticas...
      </div>
    );
  }

  if (!stats) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title="Sin estadísticas disponibles"
        description="No se pudieron obtener los datos del himnario."
        action={
          <Button size="sm" variant="outline" onClick={() => void loadStats()}>
            Reintentar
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
        title="Estadísticas del Himnario"
        subtitle={
          isElevated
            ? "Resumen completo de catálogo, proyección y biblioteca local"
            : "Resumen de consulta del himnario local"
        }
        action={
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCcliOpen(true)}
                title="Exportar reporte de uso para licencia CCLI (CSV)"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
                Exportar CCLI
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => void loadStats()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Actualizar
            </Button>
          </div>
        }
      />

      {/* Primary KPI Row (4 cards including Song Types) */}
      <section className="grid grid-cols-4 gap-4">
        <StatCard
          label="Canciones Publicadas"
          value={stats.totalSongs}
          subtitle="Vigentes y visibles"
          icon={<Music className="h-5 w-5" />}
          accentClass="bg-primary/20 text-primary ring-1 ring-primary/25"
          gradientClass="border-primary/25 bg-gradient-to-br from-primary/18 via-card to-card"
          glowClass="bg-primary/15"
        />
        <StatCard
          label="Tipos de Canción"
          value={stats.totalSongTypes}
          subtitle="Categorías activas"
          icon={<Layers className="h-5 w-5" />}
          accentClass="bg-violet-500/20 text-violet-500 ring-1 ring-violet-500/25"
          gradientClass="border-violet-500/25 bg-gradient-to-br from-violet-500/18 via-card to-card"
          glowClass="bg-violet-500/15"
        />
        <StatCard
          label="Autores / Intérpretes"
          value={stats.totalAuthors}
          subtitle="Registrados vigentes"
          icon={<Mic2 className="h-5 w-5" />}
          accentClass="bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/25"
          gradientClass="border-emerald-500/25 bg-gradient-to-br from-emerald-500/18 via-card to-card"
          glowClass="bg-emerald-500/15"
        />
        <StatCard
          label="Etiquetas (Tags)"
          value={stats.totalTags}
          subtitle="Tópicos vigentes"
          icon={<Tags className="h-5 w-5" />}
          accentClass="bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/25"
          gradientClass="border-amber-500/25 bg-gradient-to-br from-amber-500/18 via-card to-card"
          glowClass="bg-amber-500/15"
        />
      </section>

      {/* Extended Management KPIs (Editor / Administrator only) */}
      {isElevated && (
        <section className="grid grid-cols-6 gap-3">
          <div className="card-gradient rounded-xl border border-amber-500/20 bg-gradient-to-br from-amber-500/[0.11] via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Borradores</div>
              <div className="text-base font-bold tabular-nums">{stats.draftSongs}</div>
            </div>
            <FileEdit className="h-4 w-4 text-amber-500/80" />
          </div>
          <div className="card-gradient rounded-xl border border-border/80 bg-gradient-to-br from-muted/60 via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Ocultas</div>
              <div className="text-base font-bold tabular-nums">{stats.hiddenSongs}</div>
            </div>
            <EyeOff className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="card-gradient rounded-xl border border-destructive/20 bg-gradient-to-br from-destructive/[0.11] via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">En papelera</div>
              <div className="text-base font-bold tabular-nums">{stats.deletedSongs}</div>
            </div>
            <Trash2 className="h-4 w-4 text-destructive/80" />
          </div>
          <div className="card-gradient rounded-xl border border-primary/20 bg-gradient-to-br from-primary/[0.11] via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Listas de culto</div>
              <div className="text-base font-bold tabular-nums">{stats.totalSetlists}</div>
            </div>
            <ListMusic className="h-4 w-4 text-primary/80" />
          </div>
          <div className="card-gradient rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.11] via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Perfiles</div>
              <div className="text-base font-bold tabular-nums">{stats.totalUsers}</div>
            </div>
            <Users className="h-4 w-4 text-emerald-500/80" />
          </div>
          <div className="card-gradient rounded-xl border border-sky-500/20 bg-gradient-to-br from-sky-500/[0.11] via-card to-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground truncate">Multimedia</div>
              <div className="text-base font-bold tabular-nums truncate">
                {formatBytes(stats.totalLocalMediaBytes ?? 0)}
              </div>
            </div>
            <HardDrive className="h-4 w-4 text-sky-500/80 shrink-0" />
          </div>
        </section>
      )}

      {/* Charts Row: Donut Chart (Types) + Horizontal Bar Chart (Tones) */}
      <section className="grid grid-cols-2 gap-5">
        <div className="card-gradient rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Distribución por Tipo de Canción</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.distributionByType.length} tipos
            </span>
          </div>
          <div className="p-5 flex-1 flex items-center">
            {stats.distributionByType.length === 0 ? (
              <EmptyState
                compact
                icon={<PieChart className="h-5 w-5" />}
                title="Sin datos por tipo"
                description="Agrega canciones asignándoles un tipo para ver la distribución."
              />
            ) : (
              <div className="w-full">
                <DonutChart data={stats.distributionByType} centerLabel="Canciones" />
              </div>
            )}
          </div>
        </div>

        <div className="card-gradient rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Tonos Musicales Más Usados</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              Top {stats.topTones.length}
            </span>
          </div>
          <div className="p-5 flex-1">
            {stats.topTones.length === 0 ? (
              <EmptyState
                compact
                icon={<BarChart3 className="h-5 w-5" />}
                title="Sin tonos registrados"
                description="Asigna tonos musicales a tus canciones para ver las tendencias."
              />
            ) : (
              <HorizontalBarChart data={stats.topTones} />
            )}
          </div>
        </div>
      </section>

      {/* Tables Row: Top 10 Projected + Recent Songs (matching CatalogWorkspace table cards) */}
      <section className="grid grid-cols-2 gap-5 pb-2">
        {/* Top 10 Projected */}
        <div className="card-gradient rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Top 10 Más Proyectadas</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.topSongs.length}
            </span>
          </div>
          <div className="grid grid-cols-[44px_1fr_90px] px-5 py-2 bg-muted/70 dark:bg-black/25 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <div>#</div>
            <div>Canción</div>
            <div className="text-right">Vistas</div>
          </div>
          <div className="divide-y divide-border/60">
            {stats.topSongs.length === 0 ? (
              <EmptyState
                compact
                icon={<TrendingUp className="h-5 w-5" />}
                title="Sin proyecciones todavía"
                description="Las canciones proyectadas aparecerán aquí ordenadas por uso."
              />
            ) : (
              stats.topSongs.map((song, idx) => (
                <button
                  key={song.uuid}
                  type="button"
                  onClick={() => openSongInHymnal(song.uuid)}
                  className="w-full grid grid-cols-[44px_1fr_90px] items-center px-5 py-2.5 text-left hover:bg-accent/40 transition-colors"
                >
                  <span className="text-xs font-bold text-primary tabular-nums">{idx + 1}</span>
                  <div className="min-w-0 pr-3 space-y-1">
                    <div className="text-xs font-medium truncate">{song.title}</div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary/75"
                        style={{ width: `${Math.max(4, Math.round((song.views / maxViews) * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                      {song.views}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Recent Songs */}
        <div className="card-gradient rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/[0.07] via-card to-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Últimas Canciones Ingresadas</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.recentSongs.length}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_110px] px-5 py-2 bg-muted/70 dark:bg-black/25 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <div>Canción</div>
            <div className="text-right">Fecha</div>
          </div>
          <div className="divide-y divide-border/60">
            {stats.recentSongs.length === 0 ? (
              <EmptyState
                compact
                icon={<Clock className="h-5 w-5" />}
                title="Sin ingresos recientes"
                description="Las últimas canciones agregadas se mostrarán aquí."
              />
            ) : (
              stats.recentSongs.map((song) => (
                <button
                  key={song.uuid}
                  type="button"
                  onClick={() => openSongInHymnal(song.uuid)}
                  className="w-full grid grid-cols-[1fr_110px] items-center px-5 py-2.5 text-left hover:bg-accent/40 transition-colors"
                >
                  <span className="text-xs font-medium truncate pr-3">{song.title}</span>
                  <span className="text-right text-[11px] text-muted-foreground tabular-nums">
                    {song.createdAt.slice(0, 10)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Daily User Activity: Songs & Bible Verses Opened */}
      <section className="card-gradient rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/[0.09] via-card to-card shadow-sm flex flex-col overflow-hidden">
        <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarDays className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                Actividad diaria — Canciones y Versículos abiertos
              </h2>
              <p className="text-[11px] text-muted-foreground truncate">
                {dailyActivity
                  ? `Usuario: ${dailyActivity.userDisplayName}`
                  : "Métrica diaria de uso por usuario"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {isAdmin && allUsers.length > 0 && (
              <select
                aria-label="Filtrar actividad por usuario"
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                value={selectedUserUuid || activeUser?.uuid || ""}
                onChange={(e) => setSelectedUserUuid(e.target.value)}
              >
                {allUsers.map((u) => (
                  <option key={u.uuid} value={u.uuid}>
                    {u.displayName} ({u.username})
                  </option>
                ))}
              </select>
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
                  {d}d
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
                    <span>{dailyActivity.totalSongsOpened} canciones</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                    <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                    <span>{dailyActivity.totalVersesOpened} versículos</span>
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Últimos {activityDays} días
                </span>
              </div>

              {(() => {
                const maxVal = Math.max(
                  1,
                  ...dailyActivity.days.map((d) => Math.max(d.songsOpened, d.versesOpened))
                );
                return (
                  <div className="h-44 flex items-end gap-1.5 pt-4 pb-1 border-b border-border/60 overflow-x-auto">
                    {dailyActivity.days.map((point) => {
                      const songH = Math.round((point.songsOpened / maxVal) * 100);
                      const verseH = Math.round((point.versesOpened / maxVal) * 100);
                      const shortDate = point.date.slice(5); // MM-DD
                      const isDaySelected = selectedDay === point.date;
                      return (
                        <button
                          key={point.date}
                          type="button"
                          onClick={() =>
                            setSelectedDay((prev) => (prev === point.date ? null : point.date))
                          }
                          className={`flex-1 min-w-[26px] h-full flex flex-col items-center justify-end gap-1 rounded-lg px-0.5 py-1 transition-colors ${
                            isDaySelected
                              ? "bg-primary/15 ring-1 ring-primary/50"
                              : "hover:bg-accent/50"
                          }`}
                          title={`${point.date}: ${point.songsOpened} canción(es), ${point.versesOpened} versículo(s) — clic para ver detalle`}
                        >
                          <div className="flex-1 w-full flex items-end justify-center gap-0.5">
                            <div
                              className="w-2.5 rounded-t bg-primary transition-all"
                              style={{ height: point.songsOpened > 0 ? `${Math.max(8, songH)}%` : "2px", opacity: point.songsOpened > 0 ? 1 : 0.18 }}
                            />
                            <div
                              className="w-2.5 rounded-t bg-sky-500 transition-all"
                              style={{ height: point.versesOpened > 0 ? `${Math.max(8, verseH)}%` : "2px", opacity: point.versesOpened > 0 ? 1 : 0.18 }}
                            />
                          </div>
                          <span
                            className={`text-[9.5px] font-mono tabular-nums ${
                              isDaySelected
                                ? "text-primary font-bold"
                                : "text-muted-foreground"
                            }`}
                          >
                            {shortDate}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Compact Daily Breakdown (only days with activity) */}
              {(() => {
                const activeDaysList = [...dailyActivity.days]
                  .reverse()
                  .filter((d) => d.songsOpened > 0 || d.versesOpened > 0);
                if (activeDaysList.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      Aún no hay canciones ni versículos abiertos registrados en los últimos {activityDays} días.
                    </p>
                  );
                }
                return (
                  <div className="rounded-xl border border-border/70 divide-y divide-border/50 max-h-48 overflow-y-auto">
                    <div className="grid grid-cols-[1fr_110px_110px] px-4 py-1.5 bg-muted/50 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>Fecha</span>
                      <span className="text-right">Canciones</span>
                      <span className="text-right">Versículos</span>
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
                          <span className="font-mono text-muted-foreground">{row.date}</span>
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
              Cargando actividad diaria...
            </div>
          )}
        </div>
      </section>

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
              Detalle del día {selectedDay}
            </DialogTitle>
            <DialogDescription>
              {dailyActivity
                ? `Canciones y capítulos bíblicos abiertos por ${dailyActivity.userDisplayName}.`
                : "Canciones y capítulos bíblicos abiertos en la fecha seleccionada."}
            </DialogDescription>
          </DialogHeader>

          {loadingDayDetail ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Cargando detalle...
            </div>
          ) : dayDetail ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Songs opened that day */}
              <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="px-3 py-2 border-b bg-muted/40 flex items-center justify-between text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5 text-primary" />
                    Canciones abiertas
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0 text-[10px] tabular-nums">
                    {dayDetail.songs.length}
                  </span>
                </div>
                <div className="divide-y divide-border/50 max-h-64 overflow-y-auto">
                  {dayDetail.songs.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                      Sin canciones abiertas este día.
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
                    Capítulos bíblicos abiertos
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0 text-[10px] tabular-nums">
                    {dayDetail.chapters.length}
                  </span>
                </div>
                <div className="divide-y divide-border/50 max-h-64 overflow-y-auto">
                  {dayDetail.chapters.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                      Sin capítulos bíblicos abiertos este día.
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
                          {ch.count} v.
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedDay(null)}>
              Cerrar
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
                Exportar reporte de licencia CCLI
                <Badge variant="outline" className="text-[10px]">
                  Solo Administrador
                </Badge>
              </DialogTitle>
              <DialogDescription>
                Genera un archivo CSV compatible con Excel y el portal de reportes CCLI con las canciones proyectadas en el período elegido.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              {/* Church CCLI summary */}
              <div className="rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Iglesia</span>
                  <span className="font-semibold">{ccliReport?.churchName || "Iglesia Local"}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10.5px] text-muted-foreground block">N° Licencia CCLI</span>
                  <span className="font-mono font-semibold">
                    {ccliReport?.churchCcliNumber || "No configurado (Mi Iglesia)"}
                  </span>
                </div>
              </div>

              {/* Period presets */}
              <div className="space-y-2">
                <Label className="text-[11px]">Período del reporte</Label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: "30d", label: "Últimos 30 días" },
                      { id: "90d", label: "Últimos 90 días" },
                      { id: "6m", label: "6 meses" },
                      { id: "1y", label: "Último año" },
                      { id: "all", label: "Todo el historial" },
                      { id: "custom", label: "Personalizado" },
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
                      <Label className="text-[11px]">Desde</Label>
                      <Input
                        type="date"
                        value={ccliStartDate}
                        onChange={(e) => setCcliStartDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Hasta</Label>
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
                  <div className="font-medium">Excluir canciones de Dominio Público</div>
                  <p className="text-[11px] text-muted-foreground">
                    Recomendado: CCLI solo requiere reportar canciones protegidas por derechos de autor.
                  </p>
                </div>
                <Switch checked={ccliExcludePd} onCheckedChange={setCcliExcludePd} />
              </div>

              {/* Preview summary & table */}
              {loadingCcli ? (
                <div className="py-10 flex items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Calculando usos del período...
                </div>
              ) : ccliReport ? (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">Canciones a reportar</div>
                      <div className="text-base font-bold tabular-nums">{ccliReport.totalSongs}</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">Proyecciones totales</div>
                      <div className="text-base font-bold tabular-nums">{ccliReport.totalUsages}</div>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-card/70 px-3 py-2">
                      <div className="text-[10.5px] text-muted-foreground">Con N° CCLI cargado</div>
                      <div className="text-base font-bold tabular-nums">
                        {ccliReport.songsWithCcli} / {ccliReport.totalSongs}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-border/70">
                    {ccliReport.rows.length === 0 ? (
                      <div className="py-10 text-center text-muted-foreground">
                        No hay canciones proyectadas en este período con los filtros seleccionados.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-muted/80 backdrop-blur border-b border-border/70 text-[10px] uppercase text-muted-foreground">
                          <tr>
                            <th className="py-2 px-3">N° CCLI</th>
                            <th className="py-2 px-3">Canción</th>
                            <th className="py-2 px-3">Autores</th>
                            <th className="py-2 px-3 text-right">Usos</th>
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
                Cancelar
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
                Exportar CSV para CCLI
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      </PageContainer>
    </div>
  );
};
