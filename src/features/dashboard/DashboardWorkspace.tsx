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
import { toIntlLocale, useT } from "@/i18n";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import { extractSongInitials, getContrastingTextColor } from "@/components/songs/SongAvatar";
import type { Alert, BibleFavorite, BibleVersion, Setlist, SongSummary } from "@/types/models";

interface DailyPoint {
  date: string;
  songsOpened: number;
  versesOpened: number;
}

function formatTodayLocalized(locale: string): string {
  const formatted = new Intl.DateTimeFormat(toIntlLocale(locale) || "es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatShortDayLocalized(isoDate: string, locale: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat(toIntlLocale(locale) || "es", { weekday: "short" })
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
  const { t, locale } = useT();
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
        return a.title.localeCompare(b.title, toIntlLocale(locale) || "es");
      })
      .slice(0, 12);
  }, [songs, locale]);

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

  const h = new Date().getHours();
  const greeting =
    h < 12
      ? t("dashboard.greetingMorning")
      : h < 20
        ? t("dashboard.greetingAfternoon")
        : t("dashboard.greetingEvening");
  const todayLabel = formatTodayLocalized(locale);
  const displayName = activeUser?.displayName || t("dashboardExtra.defaultOperator");

  const liveStatusLabel =
    panicMode === "blackout"
      ? t("header.blackout")
      : panicMode === "clear_text"
        ? t("liveBar.badgeClearText")
        : panicMode === "screensaver" || source === "none"
          ? t("header.screensaver")
          : songTitle || t("header.liveBadge");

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
              {t("dashboard.openSetlists")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("bible")}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t("dashboard.openBible")}
            </Button>
            <Button size="sm" onClick={() => setActiveTab("hymnal")}>
              <Music className="h-3.5 w-3.5" />
              {t("dashboard.openHymnal")}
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
          <div
            className="card-glow-orb pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full transition-opacity group-hover:opacity-100 opacity-75"
            style={{ background: "radial-gradient(circle, hsl(var(--primary) / 0.24) 0%, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                {t("dashboard.totalSongs")}
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : songs.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {favoriteSongsCount > 0
                  ? t("dashboard.favoritesCount", { count: favoriteSongsCount })
                  : t("dashboard.totalSongsSub")}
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
          <div
            className="card-glow-orb pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full transition-opacity group-hover:opacity-100 opacity-75"
            style={{ background: "radial-gradient(circle, rgb(14 165 233 / 0.24) 0%, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                {t("dashboard.totalBibles")}
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : bibles.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {bibleFavorites.length > 0
                  ? t("dashboard.favoriteVersesCount", { count: bibleFavorites.length })
                  : t("dashboard.totalBiblesSub")}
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
          <div
            className="card-glow-orb pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full transition-opacity group-hover:opacity-100 opacity-75"
            style={{ background: "radial-gradient(circle, rgb(16 185 129 / 0.24) 0%, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                {t("dashboard.totalSetlists")}
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : setlists.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {t("dashboard.totalSetlistsSub")}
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
          <div
            className="card-glow-orb pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full transition-opacity group-hover:opacity-100 opacity-75"
            style={{ background: "radial-gradient(circle, rgb(245 158 11 / 0.24) 0%, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                {t("dashboard.totalAlerts")}
              </div>
              <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">
                {loading ? "—" : alerts.length}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {t("dashboard.totalAlertsSub")}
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
                <CardTitle className="truncate">{t("dashboard.frequentSongs")}</CardTitle>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {topSongs.length > 3 && (
                  <>
                    <RoundIconButton
                      size="sm"
                      title={t("dashboardExtra.scrollLeft")}
                      aria-label={t("dashboardExtra.scrollLeft")}
                      onClick={() => scrollSongShelf(-1)}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </RoundIconButton>
                    <RoundIconButton
                      size="sm"
                      title={t("dashboardExtra.scrollRight")}
                      aria-label={t("dashboardExtra.scrollRight")}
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
                  {t("dashboard.viewAll")} <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-1">
              {loading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {t("dashboardExtra.loadingSongs")}
                </div>
              ) : topSongs.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Music className="h-5 w-5" />}
                  title={t("dashboard.noSongsTitle")}
                  description={t("dashboard.noSongsDesc")}
                />
              ) : (
                <div
                  ref={songShelfRef}
                  className="flex items-start gap-3.5 overflow-x-auto pb-2 pt-1"
                  style={{ contain: "layout paint", willChange: "scroll-position" }}
                >
                  {topSongs.map((song) => {
                    const accent = song.songTypeColor?.trim() || "";
                    const initials = extractSongInitials(song.title);
                    const subLabel =
                      song.songTypeName ||
                      song.authorsLabel ||
                      song.sourceSubtitle ||
                      (song.views > 0
                        ? song.views === 1
                          ? t("dashboardExtra.useSingular", { count: song.views })
                          : t("dashboardExtra.usePlural", { count: song.views })
                        : t("nav.hymnal"));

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
                                  backgroundColor: accent,
                                  borderColor: accent,
                                  color: getContrastingTextColor(accent),
                                }
                              : undefined
                          }
                          className={`relative w-full aspect-square rounded-2xl border shadow-sm flex items-center justify-center overflow-hidden transition-transform duration-150 group-hover:scale-[1.03] ${
                            !accent
                              ? "bg-primary border-primary text-primary-foreground"
                              : ""
                          }`}
                        >
                          {/* Subtle corner sheen (radial gradient avoids GPU blur-xl passes during scroll) */}
                          <div
                            className="card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full"
                            style={{
                              background:
                                "radial-gradient(circle, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 70%)",
                            }}
                          />

                          {/* Centered initials */}
                          <span className="text-2xl font-extrabold tracking-tight select-none transition-opacity duration-150 group-hover:opacity-25">
                            {initials}
                          </span>

                          {/* Hover Play pill (matching reference shelf) */}
                          <span className="absolute inset-0 flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 transition-[opacity,transform] duration-150">
                            <span className="h-10 w-10 rounded-full bg-background/95 text-primary shadow-lg flex items-center justify-center">
                              <Play className="h-4 w-4 fill-current ml-0.5" />
                            </span>
                          </span>

                          {/* Tone badge top-left */}
                          {song.toneName && (
                            <span className="absolute top-2 left-2 rounded-md bg-background/85 px-1.5 py-0.5 text-[9.5px] font-bold font-mono text-foreground shadow-sm">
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
                <CardTitle className="truncate">{t("dashboard.activity7Days")}</CardTitle>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    {activityTotals.songs} {t("dashboard.songsShort")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    {activityTotals.verses} {t("dashboard.versesShort")}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground"
                  onClick={() => setActiveTab("stats")}
                >
                  {t("dashboard.detail")} <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {activityDays.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  {t("dashboard.noActivityWeek")}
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
                        title={t("dashboardExtra.activityDayTooltip", {
                          date: d.date,
                          songs: d.songsOpened,
                          verses: d.versesOpened,
                        })}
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
                          {formatShortDayLocalized(d.date, locale)}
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
                <CardTitle className="truncate">{t("nav.setlists")}</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("setlists")}
              >
                {t("dashboard.openModule")} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {loading ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  {t("common.loading")}
                </div>
              ) : recentSetlists.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ListMusic className="h-5 w-5" />}
                  title={t("dashboard.noSetlistsTitle")}
                  description={t("dashboard.noSetlistsDesc")}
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
                        {sl.items.length === 1
                          ? t("dashboardExtra.itemSingular", { count: sl.items.length })
                          : t("dashboardExtra.itemPlural", { count: sl.items.length })}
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
            <div
              className="card-glow-orb pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full"
              style={{ background: "radial-gradient(circle, hsl(var(--primary) / 0.25) 0%, transparent 70%)" }}
            />
            <CardHeader className="relative">
              <div className="flex items-center gap-2 min-w-0">
                <Monitor className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">{t("dashboard.projectionStatus")}</CardTitle>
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
                {projectorOpen ? t("dashboard.projectorActive") : t("dashboard.projectorClosed")}
              </span>
            </CardHeader>
            <CardContent className="relative pt-1 space-y-3">
              <div className="rounded-xl bg-background/60 border border-border/50 px-3.5 py-2.5 flex items-center justify-between gap-2 backdrop-blur-sm">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                    {t("dashboard.onScreenNow")}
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
                  {projectorOpen ? t("dashboard.closeProjector") : t("dashboard.openProjector")}
                </Button>
                <Button
                  size="sm"
                  variant={stageOpen ? "default" : "outline"}
                  className="w-full"
                  onClick={onToggleStage}
                >
                  <Tv className="h-3.5 w-3.5" />
                  {stageOpen ? t("dashboard.closeStage") : t("dashboard.openStage")}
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
                  {t("nav.styles")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 h-8 text-xs text-muted-foreground hover:bg-background/50"
                  onClick={() => setActiveTab("stats")}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  {t("nav.stats")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 h-8 text-xs text-muted-foreground hover:bg-background/50"
                  onClick={() => setActiveTab("settings")}
                >
                  <Settings className="h-3.5 w-3.5" />
                  {t("nav.settings")}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Bible Favorites */}
          <Card className="card-gradient bg-gradient-to-br from-sky-500/[0.08] via-card to-card border-border/80">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Star className="h-4 w-4 text-sky-500 shrink-0" />
                <CardTitle className="truncate">{t("dashboard.favoriteVerses")}</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("bible")}
              >
                {t("nav.bible")} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {recentFavorites.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">
                  {t("dashboard.noFavoriteVerses")}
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
                <CardTitle className="truncate">{t("dashboard.quickAlerts")}</CardTitle>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setActiveTab("alerts")}
              >
                {t("nav.alerts")} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {recentAlerts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">
                  {t("dashboard.noAlerts")}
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
