import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Clock,
  EyeOff,
  FileEdit,
  HardDrive,
  Layers,
  ListMusic,
  Mic2,
  Music,
  PieChart,
  RefreshCw,
  Tags,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { formatBytes } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { DonutChart, HorizontalBarChart } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { DashboardStats } from "@/types/models";

export const StatsWorkspace: React.FC = () => {
  const { setActiveTab, setSelectedSongUuid } = useAppStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = async () => {
    setLoading(true);
    try {
      setStats(await api.getDashboardStats());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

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
    <div className="h-full w-full overflow-y-auto p-6 space-y-5 bg-transparent">
      <PageHeader
        icon={<BarChart3 className="h-5 w-5" />}
        title="Estadísticas del Himnario"
        subtitle={
          isElevated
            ? "Resumen completo de catálogo, proyección y biblioteca local"
            : "Resumen de consulta del himnario local"
        }
        action={
          <Button size="sm" variant="outline" onClick={() => void loadStats()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        }
      />

      {/* Primary KPI Row (4 cards including Song Types) */}
      <section className="grid grid-cols-4 gap-4">
        <StatCard
          label="Canciones Publicadas"
          value={stats.totalSongs}
          subtitle="Vigentes y visibles"
          icon={<Music className="h-5 w-5" />}
          accentClass="bg-primary/12 text-primary"
        />
        <StatCard
          label="Tipos de Canción"
          value={stats.totalSongTypes}
          subtitle="Categorías activas"
          icon={<Layers className="h-5 w-5" />}
          accentClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
        />
        <StatCard
          label="Autores / Intérpretes"
          value={stats.totalAuthors}
          subtitle="Registrados vigentes"
          icon={<Mic2 className="h-5 w-5" />}
          accentClass="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
        />
        <StatCard
          label="Etiquetas (Tags)"
          value={stats.totalTags}
          subtitle="Tópicos vigentes"
          icon={<Tags className="h-5 w-5" />}
          accentClass="bg-amber-500/12 text-amber-600 dark:text-amber-400"
        />
      </section>

      {/* Extended Management KPIs (Editor / Administrator only) */}
      {isElevated && (
        <section className="grid grid-cols-6 gap-3">
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Borradores</div>
              <div className="text-base font-bold tabular-nums">{stats.draftSongs}</div>
            </div>
            <FileEdit className="h-4 w-4 text-amber-500/80" />
          </div>
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Ocultas</div>
              <div className="text-base font-bold tabular-nums">{stats.hiddenSongs}</div>
            </div>
            <EyeOff className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">En papelera</div>
              <div className="text-base font-bold tabular-nums">{stats.deletedSongs}</div>
            </div>
            <Trash2 className="h-4 w-4 text-destructive/80" />
          </div>
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Listas de culto</div>
              <div className="text-base font-bold tabular-nums">{stats.totalSetlists}</div>
            </div>
            <ListMusic className="h-4 w-4 text-primary/80" />
          </div>
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[11px] text-muted-foreground">Perfiles</div>
              <div className="text-base font-bold tabular-nums">{stats.totalUsers}</div>
            </div>
            <Users className="h-4 w-4 text-emerald-500/80" />
          </div>
          <div className="rounded-xl border bg-card px-3.5 py-2.5 shadow-sm flex items-center justify-between">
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
        <div className="rounded-2xl border bg-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between">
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

        <div className="rounded-2xl border bg-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between">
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
        <div className="rounded-2xl border bg-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Top 10 Más Proyectadas</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.topSongs.length}
            </span>
          </div>
          <div className="grid grid-cols-[44px_1fr_90px] px-5 py-2 border-b bg-muted/70 dark:bg-black/25 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
        <div className="rounded-2xl border bg-card shadow-sm flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold">Últimas Canciones Ingresadas</h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {stats.recentSongs.length}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_110px] px-5 py-2 border-b bg-muted/70 dark:bg-black/25 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
    </div>
  );
};
