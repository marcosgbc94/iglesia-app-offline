import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Heart,
  Home,
  ListMusic,
  Monitor,
  Music,
  Palette,
  Play,
  Settings,
  Star,
  Tv,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import { extractSongInitials } from "@/components/songs/SongAvatar";
import type { Alert, BibleFavorite, BibleVersion, Setlist, SongSummary } from "@/types/models";

interface DailyPoint {
  date: string;
  songsOpened: number;
  versesOpened: number;
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

function formatTodayEs(): string {
  const formatted = new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatShortDayEs(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat("es", { weekday: "short" })
    .format(dt)
    .replace(".", "")
    .slice(0, 3);
}

interface DashboardWorkspaceProps {
  onToggleProjector?: () => void;
  onToggleStage?: () => void;
}

export const DashboardWorkspace: React.FC<DashboardWorkspaceProps> = ({
  onToggleProjector,
  onToggleStage,
}) => {
  const {
    activeUser,
    church,
    setActiveTab,
    setSelectedSongUuid,
    setSelectedAlertUuid,
    openBibleReading,
  } = useAppStore();
  const {
    source,
    panicMode,
    projectorOpen,
    stageOpen,
    songTitle,
    slides,
    slideIndex,
  } = useProjectionStore();

  const [loading, setLoading] = useState(true);
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [bibleFavorites, setBibleFavorites] = useState<BibleFavorite[]>([]);
  const [activityDays, setActivityDays] = useState<DailyPoint[]>([]);
  const [activityTotals, setActivityTotals] = useState({ songs: 0, verses: 0 });
  const songShelfRef = useRef<HTMLDivElement | null>(null);

  const scrollSongShelf = (direction: -1 | 1) => {
    const el = songShelfRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 300, behavior: "smooth" });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      api.searchSongs({ includeDrafts: false }).catch(() => [] as SongSummary[]),
      api.listBibles(false).catch(() => [] as BibleVersion[]),
      api.listSetlists().catch(() => [] as Setlist[]),
      api.listAlerts().catch(() => [] as Alert[]),
      api.listBibleFavorites().catch(() => [] as BibleFavorite[]),
      api.getUserDailyActivity(activeUser?.uuid ?? null, 7).catch(() => null),
    ]).then(([s, b, sl, al, favs, act]) => {
      if (!active) return;
      setSongs(s);
      setBibles(b);
      setSetlists(sl);
      setAlerts(al);
      setBibleFavorites(favs);
      if (act) {
        setActivityDays(act.days);
        setActivityTotals({
          songs: act.totalSongsOpened,
          verses: act.totalVersesOpened,
        });
      } else {
        setActivityDays([]);
        setActivityTotals({ songs: 0, verses: 0 });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeUser?.uuid]);

  const topSongs = useMemo(() => {
    return [...songs]
      .sort((a, b) => {
        if (b.views !== a.views) return b.views - a.views;
        if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
        return a.title.localeCompare(b.title, "es");
      })
      .slice(0, 12);
  }, [songs]);

  const favoriteSongsCount = useMemo(
    () => songs.filter((s) => s.isFavorite).length,
    [songs]
  );

  const recentSetlists = useMemo(() => setlists.slice(0, 4), [setlists]);
  const recentAlerts = useMemo(() => alerts.slice(0, 4), [alerts]);
  const recentFavorites = useMemo(() => bibleFavorites.slice(0, 4), [bibleFavorites]);

  const maxActivityDay = useMemo(() => {
    return Math.max(
      1,
      ...activityDays.map((d) => Math.max(d.songsOpened, d.versesOpened))
    );
  }, [activityDays]);

  const greeting = getTimeGreeting();
  const todayLabel = formatTodayEs();
  const displayName = activeUser?.displayName || "Operador";

  const liveStatusLabel =
    panicMode === "blackout"
      ? "Pantalla Negra"
      : panicMode === "clear_text"
        ? "Solo Fondo"
        : panicMode === "screensaver" || source === "none"
          ? "Salvapantallas"
          : songTitle || "En vivo";

  return (
    <div className="page-shell overflow-y-auto pb-24">
      <PageContainer className="flex flex-col gap-5">
      <PageHeader
        icon={<Home className="h-5 w-5" />}
        title={`${greeting}, ${displayName}`}
        subtitle={[todayLabel, church?.name].filter(Boolean).join(" • ")}
        action={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("setlists")}
            >
              <ListMusic className="h-3.5 w-3.5" />
              Listas de Culto
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("bible")}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Ir a Biblia
            </Button>
            <Button size="sm" onClick={() => setActiveTab("hymnal")}>
              <Music className="h-3.5 w-3.5" />
              Ir al Himnario
            </Button>
          </div>
        }
      />

      {/* KPI Row — Gradient Accent Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab("hymnal")}
          className="card-gradient group relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/18 via-card to-card p-4 text-left shadow-sm transition-all duration-200 hover:border-primary/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-primary/15 blur-2xl transition-opacity group-hover:opacity-100 opacity-75" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                Canciones
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : songs.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {favoriteSongsCount > 0 ? `${favoriteSongsCount} favoritas` : "Abrir himnario"}
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-primary/20 text-primary ring-1 ring-primary/25 flex items-center justify-center shrink-0">
              <Music className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("bible")}
          className="card-gradient group relative overflow-hidden rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/18 via-card to-card p-4 text-left shadow-sm transition-all duration-200 hover:border-sky-500/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-sky-500/15 blur-2xl transition-opacity group-hover:opacity-100 opacity-75" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                Biblias activas
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : bibles.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {bibleFavorites.length > 0
                  ? `${bibleFavorites.length} versículos favoritos`
                  : "Abrir lectura bíblica"}
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-sky-500/20 text-sky-500 ring-1 ring-sky-500/25 flex items-center justify-center shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("setlists")}
          className="card-gradient group relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/18 via-card to-card p-4 text-left shadow-sm transition-all duration-200 hover:border-emerald-500/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-emerald-500/15 blur-2xl transition-opacity group-hover:opacity-100 opacity-75" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                Listas de Culto
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : setlists.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                Orden y cola de proyección
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/25 flex items-center justify-center shrink-0">
              <ListMusic className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("alerts")}
          className="card-gradient group relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/18 via-card to-card p-4 text-left shadow-sm transition-all duration-200 hover:border-amber-500/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-amber-500/15 blur-2xl transition-opacity group-hover:opacity-100 opacity-75" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                Alertas guardadas
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : alerts.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                Avisos y anuncios rápidos
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/25 flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5" />
            </div>
          </div>
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5">
        {/* LEFT COLUMN: Frequent Songs + 7-Day Activity + Setlists */}
        <div className="space-y-5 min-w-0">
          {/* Quick-Access Songs — Horizontal Square Shelf */}
          <Card className="card-gradient bg-gradient-to-br from-primary/[0.07] via-card to-card border-border/80">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Music className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">Canciones frecuentes</CardTitle>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {topSongs.length > 3 && (
                  <>
                    <RoundIconButton
                      size="sm"
                      title="Desplazar a la izquierda"
                      aria-label="Desplazar a la izquierda"
                      onClick={() => scrollSongShelf(-1)}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </RoundIconButton>
                    <RoundIconButton
                      size="sm"
                      title="Desplazar a la derecha"
                      aria-label="Desplazar a la derecha"
                      onClick={() => scrollSongShelf(1)}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </RoundIconButton>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground"
                  onClick={() => setActiveTab("hymnal")}
                >
                  Ver todas <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-1">
              {loading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Cargando canciones...
                </div>
              ) : topSongs.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Music className="h-5 w-5" />}
                  title="Sin canciones todavía"
                  description="Agrega tu primera canción en el Himnario para verla aquí."
                />
              ) : (
                <div
                  ref={songShelfRef}
                  className="flex items-start gap-3.5 overflow-x-auto pb-2 pt-1 scroll-smooth"
                >
                  {topSongs.map((song) => {
                    const accent = song.songTypeColor?.trim() || "";
                    const initials = extractSongInitials(song.title);
                    const subLabel =
                      song.songTypeName ||
                      song.authorsLabel ||
                      song.sourceSubtitle ||
                      (song.views > 0
                        ? `${song.views} ${song.views === 1 ? "uso" : "usos"}`
                        : "Himnario");

                    return (
                      <button
                        key={song.uuid}
                        type="button"
                        onClick={() => {
                          setSelectedSongUuid(song.uuid);
                          setActiveTab("hymnal");
                        }}
                        className="group w-[124px] shrink-0 flex flex-col items-center text-center focus:outline-none"
                      >
                        <div
                          style={
                            accent
                              ? {
                                  backgroundImage: `linear-gradient(135deg, ${accent}42 0%, ${accent}1a 55%, ${accent}0a 100%)`,
                                  borderColor: `${accent}45`,
                                  color: accent,
                                }
                              : undefined
                          }
                          className={`relative w-full aspect-square rounded-2xl border shadow-sm flex items-center justify-center overflow-hidden transition-all duration-200 group-hover:scale-[1.03] group-hover:shadow-md ${
                            !accent
                              ? "bg-gradient-to-br from-primary/25 via-primary/10 to-card border-primary/30 text-primary"
                              : ""
                          }`}
                        >
                          {/* Subtle corner glow */}
                          <div
                            style={accent ? { backgroundColor: `${accent}30` } : undefined}
                            className={`card-glow-orb pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full blur-xl ${
                              !accent ? "bg-primary/25" : ""
                            }`}
                          />

                          {/* Centered initials */}
                          <span className="text-2xl font-extrabold tracking-tight select-none transition-opacity duration-200 group-hover:opacity-25">
                            {initials}
                          </span>

                          {/* Hover Play pill (matching reference shelf) */}
                          <span className="absolute inset-0 flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200">
                            <span className="h-10 w-10 rounded-full bg-background/95 text-primary shadow-lg flex items-center justify-center">
                              <Play className="h-4 w-4 fill-current ml-0.5" />
                            </span>
                          </span>

                          {/* Tone badge top-left */}
                          {song.toneName && (
                            <span className="absolute top-2 left-2 rounded-md bg-background/75 backdrop-blur-sm px-1.5 py-0.5 text-[9.5px] font-bold font-mono text-foreground shadow-sm">
                              {song.toneName}
                            </span>
                          )}

                          {/* Favorite heart top-right */}
                          {song.isFavorite && (
                            <span className="absolute top-2 right-2">
                              <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500 drop-shadow-sm" />
                            </span>
                          )}
                        </div>

                        <div className="w-full mt-2 px-0.5">
                          <div className="text-xs font-semibold truncate group-hover:text-primary transition-colors">
                            {song.title}
                          </div>
                          <div className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                            {subLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 7-Day Activity Mini Chart */}
          <Card className="card-gradient bg-gradient-to-br from-indigo-500/[0.08] via-card to-card border-indigo-500/20">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="h-4 w-4 text-indigo-400 shrink-0" />
                <CardTitle className="truncate">Actividad de los últimos 7 días</CardTitle>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    {activityTotals.songs} canc.
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    {activityTotals.verses} vers.
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground"
                  onClick={() => setActiveTab("stats")}
                >
                  Detalle <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {activityDays.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Aún no hay actividad registrada esta semana.
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
                  {activityDays.map((d) => {
                    const songPct = Math.round((d.songsOpened / maxActivityDay) * 100);
                    const versePct = Math.round((d.versesOpened / maxActivityDay) * 100);
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setActiveTab("stats")}
                        title={`${d.date}: ${d.songsOpened} canciones · ${d.versesOpened} versículos`}
                        className="group flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <div className="flex items-center justify-center gap-1 text-[10px] font-semibold tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="text-primary">{d.songsOpened}</span>
                          <span className="text-muted-foreground/50">/</span>
                          <span className="text-sky-500">{d.versesOpened}</span>
                        </div>
                        <div className="flex-1 w-full flex items-end justify-center gap-1">
                          <div className="w-3 h-full rounded-md bg-muted/40 flex items-end overflow-hidden">
                            {d.songsOpened > 0 && (
                              <div
                                style={{ height: `${Math.max(10, songPct)}%` }}
                                className="w-full rounded-t-sm bg-primary/90 transition-all group-hover:bg-primary"
                              />
                            )}
                          </div>
                          <div className="w-3 h-full rounded-md bg-muted/40 flex items-end overflow-hidden">
                            {d.versesOpened > 0 && (
                              <div
                                style={{ height: `${Math.max(10, versePct)}%` }}
                                className="w-full rounded-t-sm bg-sky-500/85 transition-all group-hover:bg-sky-400"
                              />
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-muted-foreground capitalize">
                          {formatShortDayEs(d.date)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Setlists */}
          <Card className="card-gradient bg-gradient-to-br from-emerald-500/[0.07] via-card to-card border-border/80">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <ListMusic className="h-4 w-4 text-emerald-500 shrink-0" />
                <CardTitle className="truncate">Listas de Culto</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("setlists")}
              >
                Abrir módulo <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {loading ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Cargando listas...
                </div>
              ) : recentSetlists.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ListMusic className="h-5 w-5" />}
                  title="Sin listas de culto"
                  description="Organiza canciones, lecturas y alertas en orden para cada reunión."
                />
              ) : (
                <div className="divide-y divide-border/50">
                  {recentSetlists.map((sl) => (
                    <button
                      key={sl.uuid}
                      type="button"
                      onClick={() => setActiveTab("setlists")}
                      className="w-full flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1 text-left hover:text-primary transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{sl.name}</div>
                        {sl.serviceDate && (
                          <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                            <Calendar className="h-3 w-3" />
                            <span>{sl.serviceDate}</span>
                          </div>
                        )}
                      </div>
                      <Badge variant="secondary" className="text-[10px] shrink-0 tabular-nums">
                        {sl.items.length} {sl.items.length === 1 ? "ítem" : "ítems"}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Hero Projection Status + Bible Favorites + Alerts */}
        <div className="space-y-5 min-w-0">
          {/* Live Projection Status — Hero Gradient Card */}
          <Card className="card-gradient relative overflow-hidden border-primary/30 bg-gradient-to-br from-primary/20 via-primary/[0.06] to-card">
            <div className="card-glow-orb pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
            <CardHeader className="relative">
              <div className="flex items-center gap-2 min-w-0">
                <Monitor className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">Estado de Proyección</CardTitle>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  projectorOpen
                    ? "bg-emerald-500/20 text-emerald-500"
                    : "bg-background/60 text-muted-foreground border border-border/60"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    projectorOpen ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/50"
                  }`}
                />
                {projectorOpen ? "Proyector activo" : "Proyector cerrado"}
              </span>
            </CardHeader>
            <CardContent className="relative pt-1 space-y-3">
              <div className="rounded-xl bg-background/60 border border-border/50 px-3.5 py-2.5 flex items-center justify-between gap-2 backdrop-blur-sm">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                    En pantalla ahora
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5">
                    {liveStatusLabel}
                  </div>
                </div>
                {source !== "none" && slides.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] tabular-nums shrink-0">
                    {slideIndex + 1} / {slides.length}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant={projectorOpen ? "default" : "outline"}
                  className="w-full"
                  onClick={onToggleProjector}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  {projectorOpen ? "Cerrar Proyector" : "Abrir Proyector"}
                </Button>
                <Button
                  size="sm"
                  variant={stageOpen ? "default" : "outline"}
                  className="w-full"
                  onClick={onToggleStage}
                >
                  <Tv className="h-3.5 w-3.5" />
                  {stageOpen ? "Cerrar Retorno" : "Abrir Retorno"}
                </Button>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 h-8 text-xs text-muted-foreground hover:bg-background/50"
                  onClick={() => setActiveTab("styles")}
                >
                  <Palette className="h-3.5 w-3.5" />
                  Estilos
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 h-8 text-xs text-muted-foreground hover:bg-background/50"
                  onClick={() => setActiveTab("stats")}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Estadísticas
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 h-8 text-xs text-muted-foreground hover:bg-background/50"
                  onClick={() => setActiveTab("settings")}
                >
                  <Settings className="h-3.5 w-3.5" />
                  Ajustes
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Bible Favorites */}
          <Card className="card-gradient bg-gradient-to-br from-sky-500/[0.08] via-card to-card border-border/80">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Star className="h-4 w-4 text-sky-500 shrink-0" />
                <CardTitle className="truncate">Versículos favoritos</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("bible")}
              >
                Biblia <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {recentFavorites.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">
                  Guarda versículos favoritos desde el módulo de Biblia para acceder rápido aquí.
                </p>
              ) : (
                <div className="divide-y divide-border/50">
                  {recentFavorites.map((fav) => (
                    <button
                      key={fav.uuid}
                      type="button"
                      onClick={() => {
                        openBibleReading({
                          id: `dash-${fav.bibleCode}-${fav.bookIndex}-${fav.chapter}`,
                          label: `${fav.bookName} ${fav.chapter}`,
                          bibleCode: fav.bibleCode,
                          bookIndex: fav.bookIndex,
                          bookName: fav.bookName,
                          chapter: fav.chapter,
                          selectedVerse: fav.verse,
                        });
                        setActiveTab("bible");
                      }}
                      className="w-full py-2 first:pt-1 last:pb-1 text-left group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold group-hover:text-primary transition-colors">
                          {fav.bookName} {fav.chapter}:{fav.verse}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-medium">
                          {fav.bibleCode}
                        </span>
                      </div>
                      {fav.excerpt && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                          {fav.excerpt}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Saved Alerts */}
          <Card className="card-gradient bg-gradient-to-br from-amber-500/[0.08] via-card to-card border-border/80">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="h-4 w-4 text-amber-500 shrink-0" />
                <CardTitle className="truncate">Alertas rápidas</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("alerts")}
              >
                Alertas <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {recentAlerts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">
                  No hay alertas guardadas todavía.
                </p>
              ) : (
                <div className="divide-y divide-border/50">
                  {recentAlerts.map((al) => (
                    <button
                      key={al.uuid}
                      type="button"
                      onClick={() => {
                        setSelectedAlertUuid(al.uuid);
                        setActiveTab("alerts");
                      }}
                      className="w-full py-2 first:pt-1 last:pb-1 text-left group"
                    >
                      <div className="text-xs font-semibold truncate group-hover:text-primary transition-colors">
                        {al.title}
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                        {al.text}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      </PageContainer>
    </div>
  );
};
