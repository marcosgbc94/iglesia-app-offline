import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  Clock,
  Command,
  Flag,
  HelpCircle,
  Keyboard,
  ListMusic,
  Megaphone,
  MessageSquareText,
  Move,
  Music,
  Palette,
  Play,
  Radio,
  Search,
  Settings,
  Sparkles,
  Square,
  Timer,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { searchFaqCatalog } from "@/lib/settingsFaqCatalog";
import { useT } from "@/i18n";
import { formatSongTitle } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { notifySuccess } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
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
} from "@/components/ui/dialog";
import type {
  Alert,
  BibleVerse,
  CountdownFinishAction,
  LiveReactionKind,
  Setlist,
  SongSummary,
} from "@/types/models";

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  icon: React.ReactNode;
  onSelect: () => void;
  onAltSelect?: () => void;
  altLabel?: string;
}

interface GlobalCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery?: string;
  onOpenLowerThird: () => void;
  onOpenStageMessage: () => void;
  onOpenCountdown: () => void;
  onOpenShortcutsGuide: () => void;
}

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  open,
  onOpenChange,
  initialQuery = "",
  onOpenLowerThird,
  onOpenStageMessage,
  onOpenCountdown,
  onOpenShortcutsGuide,
}) => {
  const { t, locale } = useT();
  const {
    activeUser,
    setActiveTab,
    setSelectedSongUuid,
    setSelectedAlertUuid,
    openBibleReading,
    openSettingsSection,
    openStylesFor,
  } = useAppStore();
  const isAdmin = activeUser?.role === "Administrator";
  const { togglePanicMode, projectSlides, clearMediaOverlay } = useProjectionStore();

  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [defaultBibleCode, setDefaultBibleCode] = useState<string>("");
  const [bibleColorByCode, setBibleColorByCode] = useState<Map<string, string>>(new Map());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setSelectedIdx(0);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    });
    void Promise.all([api.listAlerts(), api.listSetlists(), api.listBibles()])
      .then(([al, sl, bibles]) => {
        setAlerts(al);
        setSetlists(sl);
        const firstActive = bibles.find((b) => b.active) ?? bibles[0];
        if (firstActive) setDefaultBibleCode(firstActive.code);
        const colorMap = new Map<string, string>();
        for (const b of bibles) {
          if (b.color) colorMap.set(b.code, b.color);
        }
        setBibleColorByCode(colorMap);
      })
      .catch(() => {});
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    const timer = window.setTimeout(() => {
      void api
        .searchSongs({ query: q || undefined, includeDrafts: false })
        .then((res) => setSongs(res.slice(0, 6)))
        .catch(() => setSongs([]));

      const looksLikeBibleRef = /\d/.test(q) && q.length >= 2;
      if ((q.length >= 3 || looksLikeBibleRef) && defaultBibleCode) {
        void api
          .searchBible(defaultBibleCode, q, 6)
          .then((res) => setVerses(res.slice(0, 6)))
          .catch(() => setVerses([]));
      } else {
        setVerses([]);
      }
    }, 90);
    return () => window.clearTimeout(timer);
  }, [open, query, defaultBibleCode]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const looksLikeBibleRef = /\d/.test(q) && verses.length > 0;
    const out: PaletteItem[] = [];

    const pushVerses = () => {
      for (const v of verses) {
        const refLabel = `${v.bookName} ${v.chapter}:${v.verse}`;
        const openInBibleOnly = () => {
          openBibleReading({
            id: `cmd-${v.bibleCode}-${v.bookIndex}-${v.chapter}`,
            label: `${v.bookName} ${v.chapter}`,
            bibleCode: v.bibleCode,
            bookIndex: v.bookIndex,
            bookName: v.bookName,
            chapter: v.chapter,
            selectedVerse: v.verse,
          });
          setActiveTab("bible");
          onOpenChange(false);
        };
        const projectVerseNow = () => {
          clearMediaOverlay();
          projectSlides(
            "bible",
            [
              {
                id: `quick-bible-${v.bibleCode}-${v.bookIndex}-${v.chapter}-${v.verse}`,
                kind: "bible",
                title: refLabel,
                subtitle: v.sectionTitle ?? undefined,
                bibleCode: v.bibleCode,
                text: v.text,
              },
            ],
            0,
            {
              songTitle: `${refLabel} (${v.bibleCode})`,
              bibleColor: bibleColorByCode.get(v.bibleCode) ?? null,
            }
          );
          openBibleReading({
            id: `cmd-${v.bibleCode}-${v.bookIndex}-${v.chapter}`,
            label: `${v.bookName} ${v.chapter}`,
            bibleCode: v.bibleCode,
            bookIndex: v.bookIndex,
            bookName: v.bookName,
            chapter: v.chapter,
            selectedVerse: v.verse,
          });
          setActiveTab("bible");
          notifySuccess(
            t("liveTools.verseLiveTitle"),
            t("liveTools.verseLiveDesc", { ref: refLabel, bible: v.bibleCode })
          );
          onOpenChange(false);
        };
        out.push({
          id: `verse-${v.bibleCode}-${v.bookIndex}-${v.chapter}-${v.verse}`,
          group: t("commandPalette.groupBible"),
          title: `${refLabel} (${v.bibleCode})`,
          subtitle: v.text,
          badge: t("commandPalette.projectBadge"),
          icon: <BookOpen className="h-3.5 w-3.5 text-sky-500" />,
          onSelect: projectVerseNow,
          onAltSelect: openInBibleOnly,
          altLabel: t("commandPalette.openInBible"),
        });
      }
    };

    const pushSongs = () => {
      for (const song of songs) {
        out.push({
          id: `song-${song.uuid}`,
          group: t("commandPalette.groupSongs"),
          title: formatSongTitle(song.title),
          subtitle: [
            song.sourceSubtitle,
            song.toneName ? `${t("commandPalette.tonePrefix")} ${song.toneName}` : null,
          ]
            .filter(Boolean)
            .join(" • "),
          icon: <Music className="h-3.5 w-3.5 text-primary" />,
          onSelect: () => {
            setSelectedSongUuid(song.uuid);
            setActiveTab("hymnal");
            onOpenChange(false);
          },
        });
      }
    };

    if (looksLikeBibleRef) {
      pushVerses();
      pushSongs();
    } else {
      pushSongs();
      pushVerses();
    }

    const matchingAlerts = alerts
      .filter((a) => !q || a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q))
      .slice(0, 4);
    for (const a of matchingAlerts) {
      out.push({
        id: `alert-${a.uuid}`,
        group: t("commandPalette.groupAlerts"),
        title: a.title,
        subtitle: a.text,
        icon: <Bell className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => {
          setSelectedAlertUuid(a.uuid);
          setActiveTab("alerts");
          onOpenChange(false);
        },
      });
    }

    const matchingSetlists = setlists
      .filter((s) => !q || s.name.toLowerCase().includes(q))
      .slice(0, 3);
    for (const s of matchingSetlists) {
      out.push({
        id: `setlist-${s.uuid}`,
        group: t("commandPalette.groupSetlists"),
        title: s.name,
        subtitle: t("commandPalette.itemsCount", { count: s.items.length }),
        icon: <ListMusic className="h-3.5 w-3.5 text-emerald-500" />,
        onSelect: () => {
          setActiveTab("setlists");
          onOpenChange(false);
        },
      });
    }

    const quickActions: PaletteItem[] = [
      {
        id: "act-lower-third",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionLowerThirdTitle"),
        subtitle: t("commandPalette.actionLowerThirdSub"),
        icon: <Megaphone className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenLowerThird();
        },
      },
      {
        id: "act-stage-message",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionStageMsgTitle"),
        subtitle: t("commandPalette.actionStageMsgSub"),
        icon: <MessageSquareText className="h-3.5 w-3.5 text-emerald-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenStageMessage();
        },
      },
      {
        id: "act-countdown",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionCountdownTitle"),
        subtitle: t("commandPalette.actionCountdownSub"),
        icon: <Timer className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenCountdown();
        },
      },
      {
        id: "act-shortcuts-guide",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionShortcutsTitle"),
        subtitle: t("commandPalette.actionShortcutsSub"),
        icon: <Keyboard className="h-3.5 w-3.5 text-primary" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenShortcutsGuide();
        },
      },
      {
        id: "act-blackout",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionBlackoutTitle"),
        icon: <Square className="h-3.5 w-3.5 text-muted-foreground" />,
        onSelect: () => {
          togglePanicMode("blackout");
          onOpenChange(false);
        },
      },
      {
        id: "act-styles",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionStylesTitle"),
        icon: <Palette className="h-3.5 w-3.5 text-primary" />,
        onSelect: () => {
          setActiveTab("styles");
          onOpenChange(false);
        },
      },
      {
        id: "act-settings",
        group: t("commandPalette.groupActions"),
        title: t("commandPalette.actionSettingsTitle"),
        icon: <Settings className="h-3.5 w-3.5 text-muted-foreground" />,
        onSelect: () => {
          setActiveTab("settings");
          onOpenChange(false);
        },
      },
    ];

    for (const act of quickActions) {
      if (
        !q ||
        act.title.toLowerCase().includes(q) ||
        (act.subtitle && act.subtitle.toLowerCase().includes(q))
      ) {
        out.push(act);
      }
    }

    if (q) {
      const faqMatches = searchFaqCatalog(query, t, {
        isAdmin,
        scope: "all",
        limit: 6,
      });
      for (const match of faqMatches) {
        const { entry } = match;
        out.push({
          id: `faq-${entry.id}`,
          group: t("commandPalette.groupHelpFaq"),
          title: match.title,
          subtitle: match.description,
          icon: <HelpCircle className="h-3.5 w-3.5 text-primary" />,
          onSelect: () => {
            onOpenChange(false);
            if (entry.target.type === "settings") {
              openSettingsSection(entry.target.section);
            } else if (entry.target.type === "styles") {
              openStylesFor(entry.target.module, entry.target.visorTarget);
            } else if (entry.target.type === "tab") {
              setActiveTab(entry.target.tab);
            } else if (entry.target.type === "action") {
              if (entry.target.action === "lower_third") onOpenLowerThird();
              else if (entry.target.action === "stage_message") onOpenStageMessage();
              else if (entry.target.action === "countdown") onOpenCountdown();
              else if (entry.target.action === "shortcuts_guide") onOpenShortcutsGuide();
            }
          },
        });
      }
    }

    return out;
  }, [
    query,
    songs,
    verses,
    bibleColorByCode,
    alerts,
    setlists,
    setSelectedSongUuid,
    setSelectedAlertUuid,
    setActiveTab,
    openBibleReading,
    onOpenChange,
    onOpenLowerThird,
    onOpenStageMessage,
    onOpenCountdown,
    onOpenShortcutsGuide,
    togglePanicMode,
    projectSlides,
    clearMediaOverlay,
    locale,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [items.length, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (items.length === 0 ? 0 : (i + 1) % items.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) =>
        items.length === 0 ? 0 : (i - 1 + items.length) % items.length
      );
    } else if (e.key === "Enter" && items[selectedIdx]) {
      e.preventDefault();
      if (e.shiftKey && items[selectedIdx].onAltSelect) {
        items[selectedIdx].onAltSelect();
      } else {
        items[selectedIdx].onSelect();
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="max-w-xl p-0 overflow-hidden gap-0">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/70">
          <Search className="h-4 w-4 text-primary shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("commandPalette.placeholder")}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              title={t("commandPalette.clearSearch")}
              className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            title={`${t("common.close")} (Esc)`}
            className="rounded border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {t("commandPalette.noMatches", { query })}
            </div>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroupHeader = item.group !== prevGroup;
              const isSelected = idx === selectedIdx;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {item.group}
                    </div>
                  )}
                  <div
                    onMouseEnter={() => setSelectedIdx(idx)}
                    className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isSelected ? "bg-primary/15 text-foreground" : "hover:bg-accent/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={item.onSelect}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold truncate">{item.title}</span>
                          {item.badge && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 px-1.5 py-0 text-[9.5px] font-semibold shrink-0">
                              <Radio className="h-2.5 w-2.5" />
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {item.subtitle && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </button>
                    {item.onAltSelect && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.onAltSelect?.();
                        }}
                        title={`${item.altLabel || t("common.open")} (Shift+Enter)`}
                        className="shrink-0 rounded-md border border-border/80 bg-background/80 hover:bg-accent px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {item.altLabel || t("common.open")}
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-border/70 bg-muted/30 flex items-center justify-between text-[10.5px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Command className="h-3 w-3" /> {t("commandPalette.footerTip")}
          </span>
          <span>{t("commandPalette.footerKeys")}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface PopoverPanelProps {
  onClose: () => void;
}

export const LowerThirdPopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const { t } = useT();
  const lowerThird = useProjectionStore((s) => s.lowerThird);
  const projectorOpen = useProjectionStore((s) => s.projectorOpen);
  const setLowerThird = useProjectionStore((s) => s.setLowerThird);
  const [bannerText, setBannerText] = useState(lowerThird?.text ?? "");
  const [fontSize, setFontSize] = useState<number>(lowerThird?.fontSize ?? 28);
  const [mode, setMode] = useState<"permanent" | "timed">(
    lowerThird?.expiresAtEpochMs ? "timed" : "permanent"
  );
  const [durationSec, setDurationSec] = useState<number>(() => {
    if (lowerThird?.totalDurationMs && lowerThird.totalDurationMs > 0) {
      return Math.max(3, Math.min(300, Math.round(lowerThird.totalDurationMs / 1000)));
    }
    return 10;
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!lowerThird?.active || !lowerThird.expiresAtEpochMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [lowerThird?.active, lowerThird?.expiresAtEpochMs]);

  const remainingLiveSec =
    lowerThird?.active && lowerThird.expiresAtEpochMs
      ? Math.max(0, Math.ceil((lowerThird.expiresAtEpochMs - nowMs) / 1000))
      : null;

  const lowerThirdPresets = [
    t("liveTools.ltPreset1"),
    t("liveTools.ltPreset2"),
    t("liveTools.ltPreset3"),
    t("liveTools.ltPreset4"),
  ];

  const handleFontSizeChange = (nextSize: number) => {
    setFontSize(nextSize);
    if (lowerThird?.active) {
      setLowerThird({ ...lowerThird, fontSize: nextSize });
    }
  };

  const handleShowBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectorOpen) return;
    const clean = bannerText.trim();
    if (!clean) return;
    const clampedSecs = Math.max(3, Math.min(300, Math.round(durationSec || 10)));
    if (mode === "timed") {
      const totalDurationMs = clampedSecs * 1000;
      setLowerThird({
        text: clean,
        active: true,
        fontSize,
        expiresAtEpochMs: Date.now() + totalDurationMs,
        totalDurationMs,
      });
      notifySuccess(
        t("liveTools.ltShownTitle"),
        t("liveTools.ltShownTimedDesc", { seconds: clampedSecs })
      );
    } else {
      setLowerThird({
        text: clean,
        active: true,
        fontSize,
        expiresAtEpochMs: null,
        totalDurationMs: null,
      });
      notifySuccess(t("liveTools.ltShownTitle"), t("liveTools.ltShownDesc"));
    }
    onClose();
  };

  const handleHideBanner = () => {
    setLowerThird(null);
    notifySuccess(t("liveTools.ltHiddenTitle"), t("liveTools.ltHiddenDesc"));
    onClose();
  };

  return (
    <form onSubmit={handleShowBanner} className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Megaphone className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>{t("liveTools.ltTitle")}</span>
            {lowerThird?.active && (
              <span className="rounded-full bg-amber-500/15 text-amber-500 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {remainingLiveSec !== null
                  ? `${t("header.liveBadge")} · ${remainingLiveSec}s`
                  : t("header.liveBadge")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t("liveTools.ltSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Mode Switcher: Permanent vs Timed Push */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1 border border-border/60">
        <button
          type="button"
          onClick={() => setMode("permanent")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all ${
            mode === "permanent"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Megaphone className="h-3 w-3" />
          <span>{t("liveTools.ltModePermanent")}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("timed")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all ${
            mode === "timed"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Timer className="h-3 w-3" />
          <span>{t("liveTools.ltModeTimed")}</span>
        </button>
      </div>

      {/* Message Input */}
      <div className="space-y-1.5">
        <Label className="block text-[11px]">{t("liveTools.ltMessageLabel")}</Label>
        <Input
          autoFocus
          maxLength={180}
          value={bannerText}
          onChange={(e) => setBannerText(e.target.value)}
          placeholder={t("liveTools.ltPlaceholder")}
          className="h-8 text-xs"
        />
      </div>

      {/* Quick Presets */}
      <div className="space-y-1">
        <span className="text-[10px] font-medium text-muted-foreground">
          {t("liveTools.ltQuickPresets")}
        </span>
        <div className="flex flex-wrap gap-1">
          {lowerThirdPresets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setBannerText(preset)}
              className="rounded-full border border-border/80 bg-muted/40 hover:bg-accent px-2 py-0.5 text-[10px] text-left transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Text Size Control */}
      <div className="rounded-xl border border-border/70 bg-muted/25 px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-foreground/90">{t("liveTools.ltFontSizeLabel")}</span>
          <span className="font-mono text-primary font-semibold tabular-nums">{fontSize}px</span>
        </div>
        <Slider
          min={20}
          max={64}
          step={2}
          value={[fontSize]}
          onValueChange={([val]) => handleFontSizeChange(val)}
        />
      </div>

      {/* Timed Push Duration Selector */}
      {mode === "timed" && (
        <div className="rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-2 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-primary" />
              {t("liveTools.ltDurationLabel")}
            </span>
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min={3}
                max={300}
                aria-label={t("liveTools.ltCustomSecondsAria")}
                value={durationSec}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) setDurationSec(Math.max(1, Math.min(300, Math.round(n))));
                }}
                className="w-12 h-6 rounded-md border border-input bg-background px-1.5 text-right text-[11px] font-mono tabular-nums outline-none focus:ring-1 focus:ring-ring"
              />
              <span className="text-[10.5px] text-muted-foreground font-mono">s</span>
            </div>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {[5, 10, 15, 30, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setDurationSec(sec)}
                className={`flex-1 min-w-[38px] rounded-lg py-1 text-[10.5px] font-mono font-semibold transition-colors ${
                  durationSec === sec
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-background/80 border border-border/70 text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      )}

      {!projectorOpen && (
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-700 dark:text-amber-300">
          {t("liveTools.projectorRequiredHint")}
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-1.5 pt-1">
        {lowerThird?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleHideBanner}>
            {t("liveTools.ltHide")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!bannerText.trim() || !projectorOpen}>
          {mode === "timed" ? <Timer className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {mode === "timed"
            ? t("liveTools.ltShowTimed", { seconds: Math.max(3, Math.min(300, Math.round(durationSec || 10))) })
            : t("liveTools.ltShow")}
        </Button>
      </div>
    </form>
  );
};

export const StageMessagePopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const { t } = useT();
  const stageMessage = useProjectionStore((s) => s.stageMessage);
  const stageOpen = useProjectionStore((s) => s.stageOpen);
  const setStageMessage = useProjectionStore((s) => s.setStageMessage);
  const [msgText, setMsgText] = useState(stageMessage?.text ?? "");

  const stageMessagePresets = [
    t("liveTools.smPreset1"),
    t("liveTools.smPreset2"),
    t("liveTools.smPreset3"),
    t("liveTools.smPreset4"),
    t("liveTools.smPreset5"),
    t("liveTools.smPreset6"),
  ];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageOpen) return;
    const clean = msgText.trim();
    if (!clean) return;
    setStageMessage({ text: clean, active: true, sentAtEpochMs: Date.now() });
    notifySuccess(t("liveTools.smSentTitle"), t("liveTools.smSentDesc"));
    onClose();
  };

  const handleClear = () => {
    setStageMessage(null);
    notifySuccess(t("liveTools.smClearedTitle"), t("liveTools.smClearedDesc"));
    onClose();
  };

  return (
    <form onSubmit={handleSend} className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <MessageSquareText className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>{t("liveTools.smTitle")}</span>
            {stageMessage?.active && (
              <span className="rounded-full bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold">
                {t("liveTools.smVisibleBadge")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t("liveTools.smSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <Label className="block text-[11px]">{t("liveTools.smMessageLabel")}</Label>
        <Input
          autoFocus
          value={msgText}
          onChange={(e) => setMsgText(e.target.value)}
          placeholder={t("liveTools.smPlaceholder")}
          className="h-8 text-xs"
        />
      </div>

      <div className="space-y-1">
        <span className="text-[10px] font-medium text-muted-foreground">{t("liveTools.smQuickPresets")}</span>
        <div className="flex flex-wrap gap-1">
          {stageMessagePresets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setMsgText(preset)}
              className="rounded-full border border-border/80 bg-muted/40 hover:bg-accent px-2 py-0.5 text-[10px] text-left transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {!stageOpen && (
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-700 dark:text-amber-300">
          {t("liveTools.stageRequiredHint")}
        </div>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-1">
        {stageMessage?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleClear}>
            {t("liveTools.smClear")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!msgText.trim() || !stageOpen}>
          <Play className="h-3 w-3" />
          {t("liveTools.smSend")}
        </Button>
      </div>
    </form>
  );
};

export const CountdownPopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const { t } = useT();
  const countdown = useProjectionStore((s) => s.countdown);
  const projectorOpen = useProjectionStore((s) => s.projectorOpen);
  const setCountdown = useProjectionStore((s) => s.setCountdown);
  const setPanicMode = useProjectionStore((s) => s.setPanicMode);

  const [mode, setMode] = useState<"countdown" | "clock">(
    countdown?.mode === "clock" ? "clock" : "countdown"
  );
  const [countdownLabel, setCountdownLabel] = useState(
    countdown?.mode === "clock"
      ? t("liveTools.cdDefaultLabel")
      : (countdown?.label ?? t("liveTools.cdDefaultLabel"))
  );
  const [clockLabel, setClockLabel] = useState(
    countdown?.mode === "clock" ? countdown.label : ""
  );
  const [minutes, setMinutes] = useState("5");
  const [finishAction, setFinishAction] = useState<CountdownFinishAction>(
    countdown?.finishAction ?? "show_message"
  );
  const [finishMessage, setFinishMessage] = useState(
    countdown?.finishMessage ?? t("liveTools.cdDefaultFinishMessage")
  );
  const [showSeconds, setShowSeconds] = useState(Boolean(countdown?.showSeconds));
  const [use24Hour, setUse24Hour] = useState(countdown?.use24Hour !== false);
  const [posX, setPosX] = useState<number>(() => {
    if (typeof countdown?.posX === "number") return Math.max(5, Math.min(95, countdown.posX));
    try {
      const saved = Number(window.localStorage.getItem("himnario.countdown.posX"));
      if (Number.isFinite(saved) && saved >= 5 && saved <= 95) return saved;
    } catch {
      // ignore
    }
    return 50;
  });
  const [posY, setPosY] = useState<number>(() => {
    if (typeof countdown?.posY === "number") return Math.max(5, Math.min(95, countdown.posY));
    try {
      const saved = Number(window.localStorage.getItem("himnario.countdown.posY"));
      if (Number.isFinite(saved) && saved >= 5 && saved <= 95) return saved;
    } catch {
      // ignore
    }
    return 50;
  });
  const [showBackground, setShowBackground] = useState<boolean>(() => {
    if (typeof countdown?.showBackground === "boolean") return countdown.showBackground;
    try {
      return window.localStorage.getItem("himnario.countdown.showBackground") === "true";
    } catch {
      return false;
    }
  });
  const [backgroundOpacity, setBackgroundOpacity] = useState<number>(() => {
    if (typeof countdown?.backgroundOpacity === "number")
      return Math.max(0, Math.min(1, countdown.backgroundOpacity));
    try {
      const raw = window.localStorage.getItem("himnario.countdown.backgroundOpacity");
      const saved = raw === null ? NaN : Number(raw);
      if (Number.isFinite(saved) && saved >= 0 && saved <= 1) return saved;
    } catch {
      // ignore
    }
    return 0.5;
  });
  const [textColor, setTextColor] = useState<string>(() => {
    if (typeof countdown?.textColor === "string" && countdown.textColor) return countdown.textColor;
    try {
      return window.localStorage.getItem("himnario.countdown.textColor") || "#ffffff";
    } catch {
      return "#ffffff";
    }
  });
  const [accentColor, setAccentColor] = useState<string>(() => {
    if (typeof countdown?.accentColor === "string" && countdown.accentColor)
      return countdown.accentColor;
    try {
      return window.localStorage.getItem("himnario.countdown.accentColor") || "#f59e0b";
    } catch {
      return "#f59e0b";
    }
  });

  const updateColors = (nextText: string, nextAccent: string) => {
    setTextColor(nextText);
    setAccentColor(nextAccent);
    try {
      window.localStorage.setItem("himnario.countdown.textColor", nextText);
      window.localStorage.setItem("himnario.countdown.accentColor", nextAccent);
    } catch {
      // ignore
    }
    if (countdown?.active) {
      setCountdown({ ...countdown, textColor: nextText, accentColor: nextAccent });
    }
  };

  const countdownPositionPresets = [
    { id: "top", label: t("liveTools.posTop"), x: 50, y: 15 },
    { id: "center", label: t("liveTools.posCenter"), x: 50, y: 50 },
    { id: "bottom", label: t("liveTools.posBottom"), x: 50, y: 85 },
    { id: "top-left", label: t("liveTools.posTopLeft"), x: 10, y: 12 },
    { id: "top-right", label: t("liveTools.posTopRight"), x: 90, y: 12 },
    { id: "bottom-left", label: t("liveTools.posBottomLeft"), x: 10, y: 88 },
    { id: "bottom-right", label: t("liveTools.posBottomRight"), x: 90, y: 88 },
  ] as const;

  const activePositionPreset =
    countdownPositionPresets.find((p) => p.x === posX && p.y === posY)?.id ?? "custom";

  const updateShowBackground = (checked: boolean) => {
    setShowBackground(checked);
    try {
      window.localStorage.setItem("himnario.countdown.showBackground", String(checked));
    } catch {
      // ignore
    }
    if (countdown?.active) {
      setCountdown({ ...countdown, showBackground: checked });
    }
  };

  const updateBackgroundOpacity = (next: number) => {
    const value = Math.max(0, Math.min(1, Math.round(next * 100) / 100));
    setBackgroundOpacity(value);
    try {
      window.localStorage.setItem("himnario.countdown.backgroundOpacity", String(value));
    } catch {
      // ignore
    }
    if (countdown?.active) {
      setCountdown({ ...countdown, backgroundOpacity: value });
    }
  };

  const updatePosition = (nextX: number, nextY: number) => {
    const x = Math.max(5, Math.min(95, Math.round(nextX)));
    const y = Math.max(5, Math.min(95, Math.round(nextY)));
    setPosX(x);
    setPosY(y);
    try {
      window.localStorage.setItem("himnario.countdown.posX", String(x));
      window.localStorage.setItem("himnario.countdown.posY", String(y));
    } catch {
      // ignore
    }
    if (countdown?.active) {
      setCountdown({ ...countdown, posX: x, posY: y });
    }
  };

  const startCountdownWithMinutes = (mins: number) => {
    if (!projectorOpen) return;
    const safeMins = Math.max(1, Math.min(180, Math.round(mins)));
    const totalMs = safeMins * 60 * 1000;
    setCountdown({
      mode: "countdown",
      label: countdownLabel.trim() || t("liveTools.cdDefaultLabel"),
      targetEpochMs: Date.now() + totalMs,
      totalDurationMs: totalMs,
      finishAction,
      finishMessage: finishMessage.trim() || t("liveTools.cdDefaultFinishMessageShort"),
      active: true,
      posX,
      posY,
      showBackground,
      backgroundOpacity,
      textColor,
      accentColor,
    });
    const { mediaOverlay, panicMode } = useProjectionStore.getState();
    if (!(mediaOverlay && panicMode === "normal")) {
      setPanicMode("screensaver");
    }
    notifySuccess(
      t("liveTools.cdStartedTitle"),
      t("liveTools.cdStartedDesc", { minutes: safeMins })
    );
    onClose();
  };

  const startLiveClock = () => {
    if (!projectorOpen) return;
    setCountdown({
      mode: "clock",
      label: clockLabel.trim(),
      targetEpochMs: 0,
      active: true,
      showSeconds,
      use24Hour,
      posX,
      posY,
      showBackground,
      backgroundOpacity,
      textColor,
      accentColor,
    });
    const { mediaOverlay, panicMode } = useProjectionStore.getState();
    if (!(mediaOverlay && panicMode === "normal")) {
      setPanicMode("screensaver");
    }
    notifySuccess(t("liveTools.clockStartedTitle"), t("liveTools.clockStartedDesc"));
    onClose();
  };

  const handleStopCountdown = () => {
    const wasClock = countdown?.mode === "clock";
    setCountdown(null);
    notifySuccess(
      wasClock ? t("liveTools.clockStoppedTitle") : t("liveTools.cdStoppedTitle"),
      wasClock ? t("liveTools.clockStoppedDesc") : t("liveTools.cdStoppedDesc")
    );
    onClose();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "clock") {
          startLiveClock();
        } else {
          startCountdownWithMinutes(Number(minutes) || 5);
        }
      }}
      className="space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            {mode === "clock" ? (
              <Clock className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            ) : (
              <Timer className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            )}
            <span>{mode === "clock" ? t("liveTools.clockTitle") : t("liveTools.cdTitle")}</span>
            {countdown?.active && (
              <span className="rounded-full bg-sky-500/15 text-sky-500 px-1.5 py-0.5 text-[10px] font-semibold">
                {countdown.mode === "clock"
                  ? t("liveTools.clockActiveBadge")
                  : t("liveTools.cdActiveBadge")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {mode === "clock" ? t("liveTools.clockSubtitle") : t("liveTools.cdSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Mode switcher: Countdown | Clock */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1">
        <button
          type="button"
          onClick={() => setMode("countdown")}
          className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            mode === "countdown"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Timer className="h-3 w-3" />
          <span>{t("liveTools.cdTitle")}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("clock")}
          className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            mode === "clock"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="h-3 w-3" />
          <span>{t("liveTools.clockModeTab")}</span>
        </button>
      </div>

      <div className="max-h-[60vh] overflow-y-auto pr-0.5 space-y-3">
        {mode === "countdown" ? (
          <>
            <div className="grid grid-cols-[1fr_84px] gap-2">
              <div className="space-y-1">
                <Label className="block text-[11px]">{t("liveTools.cdLabel")}</Label>
                <Input
                  autoFocus
                  value={countdownLabel}
                  onChange={(e) => setCountdownLabel(e.target.value)}
                  placeholder={t("liveTools.cdDefaultLabel")}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="block text-[11px]">{t("liveTools.cdMinutes")}</Label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-medium text-muted-foreground">
                {t("liveTools.cdQuickDurations")}
              </span>
              <div className="flex flex-wrap gap-1">
                {[3, 5, 10, 15, 20].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinutes(String(m))}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors ${
                      Number(minutes) === m
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/40 border-border/80 text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    {t("liveTools.cdMinutesChip", { count: m })}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <Label className="block text-[11px]">{t("liveTools.clockLabel")}</Label>
              <Input
                autoFocus
                value={clockLabel}
                onChange={(e) => setClockLabel(e.target.value)}
                placeholder={t("liveTools.clockLabelPlaceholder")}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setShowSeconds((v) => !v)}
                className={`h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors ${
                  showSeconds
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted/40 border-border/80 text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {showSeconds ? t("liveTools.clockWithSeconds") : t("liveTools.clockNoSeconds")}
              </button>
              <button
                type="button"
                onClick={() => setUse24Hour((v) => !v)}
                className={`h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors ${
                  use24Hour
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted/40 border-border/80 text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {use24Hour ? t("liveTools.clock24h") : t("liveTools.clock12h")}
              </button>
            </div>
          </>
        )}

        {/* Multiple collapsible sections for secondary options */}
        <Accordion type="multiple" defaultValue={[]} className="space-y-2 pt-1">
          {mode === "countdown" && (
            <AccordionItem value="finish">
              <AccordionTrigger>
                <Flag className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span className="truncate">{t("liveTools.cdAtZero")}</span>
              </AccordionTrigger>
              <AccordionContent className="p-2.5 space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "show_message", label: t("liveTools.cdFinishMessageOpt") },
                      { id: "hide_to_screensaver", label: t("liveTools.cdFinishScreensaverOpt") },
                      { id: "keep_zero", label: t("liveTools.cdFinishKeepZeroOpt") },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFinishAction(opt.id)}
                      className={`h-7 px-2 rounded-lg text-[10.5px] font-medium border transition-colors ${
                        finishAction === opt.id
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted/40 border-border/80 text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {finishAction === "show_message" && (
                  <Input
                    value={finishMessage}
                    onChange={(e) => setFinishMessage(e.target.value)}
                    placeholder={t("liveTools.cdFinishPlaceholder")}
                    className="h-8 text-xs"
                  />
                )}
              </AccordionContent>
            </AccordionItem>
          )}

          <AccordionItem value="appearance">
            <AccordionTrigger>
              <Palette className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="truncate">{t("liveTools.appearanceSection")}</span>
            </AccordionTrigger>
            <AccordionContent className="p-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium">{t("liveTools.widgetBgTitle")}</div>
                  <p className="text-[10px] text-muted-foreground">
                    {t("liveTools.widgetBgDesc")}
                  </p>
                </div>
                <Switch checked={showBackground} onCheckedChange={updateShowBackground} />
              </div>

              {showBackground && (
                <div className="space-y-1 rounded-lg border border-border/70 bg-background/60 px-2.5 py-2">
                  <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                    <span>{t("liveTools.widgetBgOpacity")}</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(backgroundOpacity * 100)}%
                    </span>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    step={1}
                    value={[Math.round(backgroundOpacity * 100)]}
                    onValueChange={([val]) => updateBackgroundOpacity(val / 100)}
                    aria-label={t("liveTools.widgetBgOpacity")}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="rounded-lg border border-border/70 bg-background/60 px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                  <span
                    className="relative inline-block h-4 w-4 rounded-full border border-black/20 dark:border-white/25 shadow-sm overflow-hidden shrink-0"
                    style={{ backgroundColor: textColor }}
                  >
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => updateColors(e.target.value, accentColor)}
                      className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                      aria-label={t("liveTools.numbersColorAria")}
                    />
                  </span>
                  <span className="text-[11px] font-medium truncate">
                    {t("liveTools.numbersColorLabel")}
                  </span>
                </label>
                <label className="rounded-lg border border-border/70 bg-background/60 px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                  <span
                    className="relative inline-block h-4 w-4 rounded-full border border-black/20 dark:border-white/25 shadow-sm overflow-hidden shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => updateColors(textColor, e.target.value)}
                      className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                      aria-label={t("liveTools.accentColorAria")}
                    />
                  </span>
                  <span className="text-[11px] font-medium truncate">
                    {t("liveTools.accentColorLabel")}
                  </span>
                </label>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="position">
            <AccordionTrigger>
              <Move className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="truncate">{t("liveTools.screenPosition")}</span>
            </AccordionTrigger>
            <AccordionContent className="p-2.5 space-y-2.5">
              <Select
                value={activePositionPreset}
                onValueChange={(val) => {
                  const found = countdownPositionPresets.find((p) => p.id === val);
                  if (found) updatePosition(found.x, found.y);
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {countdownPositionPresets.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.label}
                    </SelectItem>
                  ))}
                  {activePositionPreset === "custom" && (
                    <SelectItem value="custom" className="text-xs">
                      {t("liveTools.posCustom", { x: posX, y: posY })}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{t("liveTools.posHorizontal")}</span>
                    <span className="font-mono tabular-nums">{posX}%</span>
                  </div>
                  <Slider
                    min={5}
                    max={95}
                    step={1}
                    value={[posX]}
                    onValueChange={([val]) => updatePosition(val, posY)}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{t("liveTools.posVertical")}</span>
                    <span className="font-mono tabular-nums">{posY}%</span>
                  </div>
                  <Slider
                    min={5}
                    max={95}
                    step={1}
                    value={[posY]}
                    onValueChange={([val]) => updatePosition(posX, val)}
                  />
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      {!projectorOpen && (
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-700 dark:text-amber-300">
          {t("liveTools.projectorRequiredHint")}
        </div>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-1">
        {countdown?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleStopCountdown}>
            {countdown.mode === "clock" ? t("liveTools.clockHideBtn") : t("liveTools.cdStopBtn")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!projectorOpen}>
          {mode === "clock" ? (
            <>
              <Clock className="h-3 w-3" />
              {t("liveTools.clockShowBtn")}
            </>
          ) : (
            <>
              <Timer className="h-3 w-3" />
              {t("liveTools.cdStartBtn")}
            </>
          )}
        </Button>
      </div>
    </form>
  );
};

interface ReactionPresetDef {
  kind: LiveReactionKind;
  emoji: string;
  labelKey:
    | "liveTools.reactionFireworks"
    | "liveTools.reactionConfetti"
    | "liveTools.reactionHearts"
    | "liveTools.reactionSparkles"
    | "liveTools.reactionAmen"
    | "liveTools.reactionGlory"
    | "liveTools.reactionHallelujah"
    | "liveTools.reactionChristComes"
    | "liveTools.reactionBirthday"
    | "liveTools.reactionApplause";
  accentClass: string;
}

const REACTION_PRESETS: ReactionPresetDef[] = [
  {
    kind: "fireworks",
    emoji: "🎆",
    labelKey: "liveTools.reactionFireworks",
    accentClass: "hover:border-amber-500/60 hover:bg-amber-500/10",
  },
  {
    kind: "confetti",
    emoji: "🎉",
    labelKey: "liveTools.reactionConfetti",
    accentClass: "hover:border-sky-500/60 hover:bg-sky-500/10",
  },
  {
    kind: "hearts",
    emoji: "❤️",
    labelKey: "liveTools.reactionHearts",
    accentClass: "hover:border-rose-500/60 hover:bg-rose-500/10",
  },
  {
    kind: "sparkles",
    emoji: "✨",
    labelKey: "liveTools.reactionSparkles",
    accentClass: "hover:border-yellow-500/60 hover:bg-yellow-500/10",
  },
  {
    kind: "amen",
    emoji: "🙌",
    labelKey: "liveTools.reactionAmen",
    accentClass: "hover:border-emerald-500/60 hover:bg-emerald-500/10",
  },
  {
    kind: "glory",
    emoji: "🙏",
    labelKey: "liveTools.reactionGlory",
    accentClass: "hover:border-amber-400/60 hover:bg-amber-400/10",
  },
  {
    kind: "hallelujah",
    emoji: "🕊️",
    labelKey: "liveTools.reactionHallelujah",
    accentClass: "hover:border-cyan-500/60 hover:bg-cyan-500/10",
  },
  {
    kind: "christ_comes",
    emoji: "👑",
    labelKey: "liveTools.reactionChristComes",
    accentClass: "hover:border-fuchsia-500/60 hover:bg-fuchsia-500/10",
  },
  {
    kind: "birthday",
    emoji: "🎂",
    labelKey: "liveTools.reactionBirthday",
    accentClass: "hover:border-pink-500/60 hover:bg-pink-500/10",
  },
  {
    kind: "applause",
    emoji: "👏",
    labelKey: "liveTools.reactionApplause",
    accentClass: "hover:border-violet-500/60 hover:bg-violet-500/10",
  },
];

const REACTION_DURATION_OPTIONS = [
  { value: "5000", label: "5s" },
  { value: "10000", label: "10s" },
  { value: "15000", label: "15s" },
  { value: "20000", label: "20s" },
  { value: "30000", label: "30s" },
  { value: "60000", label: "1m" },
] as const;

export const ReactionPopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const { t } = useT();
  const reaction = useProjectionStore((s) => s.reaction);
  const projectorOpen = useProjectionStore((s) => s.projectorOpen);
  const triggerReaction = useProjectionStore((s) => s.triggerReaction);
  const clearReaction = useProjectionStore((s) => s.clearReaction);
  const [durationMs, setDurationMs] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem("himnario.reactions.durationMs");
      if (saved && REACTION_DURATION_OPTIONS.some((o) => o.value === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return "5000";
  });

  const handleDurationChange = (val: string) => {
    setDurationMs(val);
    try {
      window.localStorage.setItem("himnario.reactions.durationMs", val);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-pink-500 shrink-0" />
            <span>{t("liveTools.reactionTitle")}</span>
            {reaction && (
              <span className="rounded-full bg-pink-500/15 text-pink-500 px-1.5 py-0.5 text-[10px] font-semibold">
                {t("liveTools.reactionActiveBadge")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t("liveTools.reactionSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Duration selector */}
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] text-muted-foreground font-medium">
          {t("liveTools.reactionDurationLabel")}
        </Label>
        <Select value={durationMs} onValueChange={handleDurationChange}>
          <SelectTrigger className="h-7 w-24 text-xs rounded-lg">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REACTION_DURATION_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs tabular-nums">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Built-in Reaction Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {REACTION_PRESETS.map((preset) => {
          const isActive = reaction?.kind === preset.kind;
          return (
            <button
              key={preset.kind}
              type="button"
              disabled={!projectorOpen}
              onClick={() => {
                if (!projectorOpen) return;
                triggerReaction(preset.kind, Number(durationMs));
              }}
              className={`group flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all enabled:active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed ${
                isActive
                  ? "border-pink-500/70 bg-pink-500/12 text-foreground shadow-sm ring-1 ring-pink-500/25"
                  : `border-border/75 bg-muted/30 text-foreground ${
                      projectorOpen ? preset.accentClass : ""
                    }`
              }`}
            >
              <span
                className="text-lg leading-none select-none transition-transform group-enabled:group-hover:scale-110 shrink-0"
                aria-hidden="true"
              >
                {preset.emoji}
              </span>
              <span className="text-[11.5px] font-semibold truncate">{t(preset.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {!projectorOpen && (
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-700 dark:text-amber-300">
          {t("liveTools.projectorRequiredHint")}
        </div>
      )}

      {reaction && (
        <div className="flex items-center justify-end pt-0.5">
          <Button type="button" size="sm" variant="destructive" onClick={clearReaction}>
            <Square className="h-3 w-3 fill-current" />
            {t("liveTools.reactionStopBtn")}
          </Button>
        </div>
      )}
    </div>
  );
};
