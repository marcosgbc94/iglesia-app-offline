import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  Clock,
  Command,
  Keyboard,
  ListMusic,
  Megaphone,
  MessageSquareText,
  Music,
  Palette,
  Play,
  Radio,
  Search,
  Settings,
  Square,
  Timer,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { notifySuccess } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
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
  Setlist,
  SongSummary,
} from "@/types/models";

interface PaletteItem {
  id: string;
  group: "Canciones" | "Biblia" | "Alertas" | "Listas" | "Acciones";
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
  const { setActiveTab, setSelectedSongUuid, setSelectedAlertUuid, openBibleReading } =
    useAppStore();
  const { togglePanicMode, projectSlides, clearMediaOverlay } = useProjectionStore();

  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [defaultBibleCode, setDefaultBibleCode] = useState<string>("");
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
            { songTitle: `${refLabel} (${v.bibleCode})` }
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
          notifySuccess("Versículo al aire", `${refLabel} (${v.bibleCode}) proyectado.`);
          onOpenChange(false);
        };
        out.push({
          id: `verse-${v.bibleCode}-${v.bookIndex}-${v.chapter}-${v.verse}`,
          group: "Biblia",
          title: `${refLabel} (${v.bibleCode})`,
          subtitle: v.text,
          badge: "Proyectar",
          icon: <BookOpen className="h-3.5 w-3.5 text-sky-500" />,
          onSelect: projectVerseNow,
          onAltSelect: openInBibleOnly,
          altLabel: "Abrir en Biblia",
        });
      }
    };

    const pushSongs = () => {
      for (const song of songs) {
        out.push({
          id: `song-${song.uuid}`,
          group: "Canciones",
          title: song.title,
          subtitle: [song.sourceSubtitle, song.toneName ? `Tono ${song.toneName}` : null]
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
        group: "Alertas",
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
        group: "Listas",
        title: s.name,
        subtitle: `${s.items.length} elemento(s)`,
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
        group: "Acciones",
        title: "Banner inferior (Lower Third)",
        subtitle: "Mostrar aviso sin cortar la proyección actual",
        icon: <Megaphone className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenLowerThird();
        },
      },
      {
        id: "act-stage-message",
        group: "Acciones",
        title: "Mensaje privado a Escenario (Músicos)",
        subtitle: "Aviso visible solo en el retorno de escenario, nunca en el proyector",
        icon: <MessageSquareText className="h-3.5 w-3.5 text-emerald-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenStageMessage();
        },
      },
      {
        id: "act-countdown",
        group: "Acciones",
        title: "Cuenta regresiva en Salvapantallas",
        subtitle: "Temporizador previo al inicio del culto",
        icon: <Timer className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenCountdown();
        },
      },
      {
        id: "act-shortcuts-guide",
        group: "Acciones",
        title: "Guía rápida de atajos de teclado (F1)",
        subtitle: "Ver todas las teclas rápidas activas",
        icon: <Keyboard className="h-3.5 w-3.5 text-primary" />,
        onSelect: () => {
          onOpenChange(false);
          onOpenShortcutsGuide();
        },
      },
      {
        id: "act-blackout",
        group: "Acciones",
        title: "Alternar Pantalla Negra (Blackout)",
        icon: <Square className="h-3.5 w-3.5 text-muted-foreground" />,
        onSelect: () => {
          togglePanicMode("blackout");
          onOpenChange(false);
        },
      },
      {
        id: "act-styles",
        group: "Acciones",
        title: "Abrir Estilos de Visores",
        icon: <Palette className="h-3.5 w-3.5 text-primary" />,
        onSelect: () => {
          setActiveTab("styles");
          onOpenChange(false);
        },
      },
      {
        id: "act-settings",
        group: "Acciones",
        title: "Abrir Configuración",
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

    return out;
  }, [
    query,
    songs,
    verses,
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
            placeholder="Buscar canciones, versículos, alertas, listas o acciones..."
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              title="Limpiar búsqueda"
              className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            title="Cerrar (Esc)"
            className="rounded border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Sin coincidencias para "{query}".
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
                        title={`${item.altLabel || "Abrir"} (Shift+Enter)`}
                        className="shrink-0 rounded-md border border-border/80 bg-background/80 hover:bg-accent px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {item.altLabel || "Abrir"}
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
            <Command className="h-3 w-3" /> Ej: &quot;jn 3 16&quot; para proyectar versículo al instante
          </span>
          <span>↑↓ navegar • Enter proyectar / abrir</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface PopoverPanelProps {
  onClose: () => void;
}

const LOWER_THIRD_PRESETS = [
  "Niños pasan a Escuela Dominical",
  "Por favor silenciar teléfonos celulares",
  "Favor mover vehículo estacionado en la entrada",
  "Bienvenidos a nuestra reunión de hoy",
];

export const LowerThirdPopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const lowerThird = useProjectionStore((s) => s.lowerThird);
  const setLowerThird = useProjectionStore((s) => s.setLowerThird);
  const [bannerText, setBannerText] = useState(lowerThird?.text ?? "");

  const handleShowBanner = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = bannerText.trim();
    if (!clean) return;
    setLowerThird({ text: clean, active: true });
    notifySuccess("Banner en vivo", "El aviso se muestra en la parte inferior del visor.");
    onClose();
  };

  const handleHideBanner = () => {
    setLowerThird(null);
    notifySuccess("Banner ocultado", "Se quitó el aviso superpuesto.");
    onClose();
  };

  return (
    <form onSubmit={handleShowBanner} className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Megaphone className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>Banner inferior</span>
            {lowerThird?.active && (
              <span className="rounded-full bg-amber-500/15 text-amber-500 px-1.5 py-0.5 text-[10px] font-semibold">
                En vivo
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Aviso discreto sin interrumpir la proyección.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <Label className="block text-[11px]">Mensaje</Label>
        <Input
          autoFocus
          value={bannerText}
          onChange={(e) => setBannerText(e.target.value)}
          placeholder="Ej. Auto patente XX-1234 con luces encendidas..."
          className="h-8 text-xs"
        />
      </div>

      <div className="space-y-1">
        <span className="text-[10px] font-medium text-muted-foreground">Atajos rápidos</span>
        <div className="flex flex-wrap gap-1">
          {LOWER_THIRD_PRESETS.map((preset) => (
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

      <div className="flex items-center justify-end gap-1.5 pt-1">
        {lowerThird?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleHideBanner}>
            Ocultar
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!bannerText.trim()}>
          <Play className="h-3 w-3" />
          Mostrar
        </Button>
      </div>
    </form>
  );
};

const STAGE_MESSAGE_PRESETS = [
  "Repetir el coro",
  "Bajar intensidad / suave",
  "Quedan 5 minutos",
  "Micrófono 2 encendido",
  "Pasar al siguiente canto",
  "Momento de oración",
];

export const StageMessagePopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const stageMessage = useProjectionStore((s) => s.stageMessage);
  const setStageMessage = useProjectionStore((s) => s.setStageMessage);
  const [msgText, setMsgText] = useState(stageMessage?.text ?? "");

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = msgText.trim();
    if (!clean) return;
    setStageMessage({ text: clean, active: true, sentAtEpochMs: Date.now() });
    notifySuccess("Mensaje enviado a Escenario", "Visible solo en el retorno de músicos (no en el proyector).");
    onClose();
  };

  const handleClear = () => {
    setStageMessage(null);
    notifySuccess("Mensaje de escenario ocultado", "Se quitó el aviso privado.");
    onClose();
  };

  return (
    <form onSubmit={handleSend} className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <MessageSquareText className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>Mensaje a Escenario</span>
            {stageMessage?.active && (
              <span className="rounded-full bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold">
                Visible
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Solo aparece en el Retorno de Escenario y en /stage LAN. Nunca en el proyector.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <Label className="block text-[11px]">Aviso privado para músicos / predicador</Label>
        <Input
          autoFocus
          value={msgText}
          onChange={(e) => setMsgText(e.target.value)}
          placeholder="Ej. Repetir coro, quedan 5 min..."
          className="h-8 text-xs"
        />
      </div>

      <div className="space-y-1">
        <span className="text-[10px] font-medium text-muted-foreground">Mensajes rápidos</span>
        <div className="flex flex-wrap gap-1">
          {STAGE_MESSAGE_PRESETS.map((preset) => (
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

      <div className="flex items-center justify-end gap-1.5 pt-1">
        {stageMessage?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleClear}>
            Quitar
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!msgText.trim()}>
          <Play className="h-3 w-3" />
          Enviar a Escenario
        </Button>
      </div>
    </form>
  );
};

export const CountdownPopoverContent: React.FC<PopoverPanelProps> = ({ onClose }) => {
  const countdown = useProjectionStore((s) => s.countdown);
  const setCountdown = useProjectionStore((s) => s.setCountdown);
  const setPanicMode = useProjectionStore((s) => s.setPanicMode);

  const [mode, setMode] = useState<"countdown" | "clock">(
    countdown?.mode === "clock" ? "clock" : "countdown"
  );
  const [countdownLabel, setCountdownLabel] = useState(
    countdown?.mode === "clock" ? "Comenzamos en" : (countdown?.label ?? "Comenzamos en")
  );
  const [clockLabel, setClockLabel] = useState(
    countdown?.mode === "clock" ? countdown.label : ""
  );
  const [minutes, setMinutes] = useState("5");
  const [finishAction, setFinishAction] = useState<CountdownFinishAction>(
    countdown?.finishAction ?? "show_message"
  );
  const [finishMessage, setFinishMessage] = useState(
    countdown?.finishMessage ?? "¡Bienvenidos a nuestra reunión!"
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

  const COUNTDOWN_POSITION_PRESETS = [
    { id: "top", label: "Arriba", x: 50, y: 15 },
    { id: "center", label: "Centro", x: 50, y: 50 },
    { id: "bottom", label: "Abajo", x: 50, y: 85 },
    { id: "top-left", label: "Superior izquierda", x: 10, y: 12 },
    { id: "top-right", label: "Superior derecha", x: 90, y: 12 },
    { id: "bottom-left", label: "Inferior izquierda", x: 10, y: 88 },
    { id: "bottom-right", label: "Inferior derecha", x: 90, y: 88 },
  ] as const;

  const activePositionPreset =
    COUNTDOWN_POSITION_PRESETS.find((p) => p.x === posX && p.y === posY)?.id ?? "custom";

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
    const safeMins = Math.max(1, Math.min(180, Math.round(mins)));
    const totalMs = safeMins * 60 * 1000;
    setCountdown({
      mode: "countdown",
      label: countdownLabel.trim() || "Comenzamos en",
      targetEpochMs: Date.now() + totalMs,
      totalDurationMs: totalMs,
      finishAction,
      finishMessage: finishMessage.trim() || "¡Bienvenidos!",
      active: true,
      posX,
      posY,
      showBackground,
      textColor,
      accentColor,
    });
    setPanicMode("screensaver");
    notifySuccess("Cuenta regresiva iniciada", `${safeMins} min en el salvapantallas.`);
    onClose();
  };

  const startLiveClock = () => {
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
      textColor,
      accentColor,
    });
    setPanicMode("screensaver");
    notifySuccess("Reloj en vivo", "Se muestra la hora actual en el salvapantallas.");
    onClose();
  };

  const handleStopCountdown = () => {
    const wasClock = countdown?.mode === "clock";
    setCountdown(null);
    notifySuccess(
      wasClock ? "Reloj ocultado" : "Cuenta regresiva detenida",
      wasClock ? "Se ocultó el reloj del salvapantallas." : "El temporizador fue ocultado."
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
            <span>{mode === "clock" ? "Reloj en vivo" : "Cuenta regresiva"}</span>
            {countdown?.active && (
              <span className="rounded-full bg-sky-500/15 text-sky-500 px-1.5 py-0.5 text-[10px] font-semibold">
                {countdown.mode === "clock" ? "Reloj activo" : "Activa"}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {mode === "clock"
              ? "Muestra la hora actual sobre el salvapantallas."
              : "Temporizador sobre el salvapantallas antes del culto."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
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
          <span>Cuenta regresiva</span>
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
          <span>Reloj actual</span>
        </button>
      </div>

      {mode === "countdown" ? (
        <>
          <div className="grid grid-cols-[1fr_84px] gap-2">
            <div className="space-y-1">
              <Label className="block text-[11px]">Texto de bienvenida</Label>
              <Input
                autoFocus
                value={countdownLabel}
                onChange={(e) => setCountdownLabel(e.target.value)}
                placeholder="Comenzamos en"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="block text-[11px]">Minutos</Label>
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
            <span className="text-[10px] font-medium text-muted-foreground">Duración rápida</span>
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
                  {m} min
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-border/60">
            <span className="text-[10px] font-medium text-muted-foreground">Al llegar a 00:00</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "show_message", label: "Mensaje" },
                  { id: "hide_to_screensaver", label: "Salvapantallas" },
                  { id: "keep_zero", label: "Quedar 00:00" },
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
                placeholder="Ej. ¡Bienvenidos a nuestra reunión!"
                className="h-8 text-xs"
              />
            )}
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1">
            <Label className="block text-[11px]">Título superior (opcional)</Label>
            <Input
              autoFocus
              value={clockLabel}
              onChange={(e) => setClockLabel(e.target.value)}
              placeholder="Ej. Bienvenidos (o dejar vacío)"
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
              {showSeconds ? "Con segundos (HH:MM:SS)" : "Sin segundos (HH:MM)"}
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
              {use24Hour ? "Formato 24h" : "Formato 12h"}
            </button>
          </div>
        </>
      )}

      {/* Position & widget background controls (for both Countdown and Clock) */}
      <div className="space-y-2.5 pt-2 border-t border-border/60">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-2.5 py-1.5">
          <div className="min-w-0">
            <div className="text-[11px] font-medium">Fondo estilo widget</div>
            <p className="text-[10px] text-muted-foreground">
              Recuadro oscuro semitransparente (50%) para mejor lectura.
            </p>
          </div>
          <Switch checked={showBackground} onCheckedChange={updateShowBackground} />
        </div>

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
                aria-label="Color de números"
              />
            </span>
            <span className="text-[11px] font-medium truncate">Números</span>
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
                aria-label="Color de título y barra"
              />
            </span>
            <span className="text-[11px] font-medium truncate">Título / barra</span>
          </label>
        </div>

        <div className="space-y-1">
          <Label className="text-[10.5px] text-muted-foreground">Posición en pantalla</Label>
          <Select
            value={activePositionPreset}
            onValueChange={(val) => {
              const found = COUNTDOWN_POSITION_PRESETS.find((p) => p.id === val);
              if (found) updatePosition(found.x, found.y);
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COUNTDOWN_POSITION_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs">
                  {p.label}
                </SelectItem>
              ))}
              {activePositionPreset === "custom" && (
                <SelectItem value="custom" className="text-xs">
                  Personalizado ({posX}%, {posY}%)
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Horizontal (X)</span>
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
              <span>Vertical (Y)</span>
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
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-1">
        {countdown?.active && (
          <Button type="button" size="sm" variant="destructive" onClick={handleStopCountdown}>
            {countdown.mode === "clock" ? "Ocultar reloj" : "Detener"}
          </Button>
        )}
        <Button type="submit" size="sm">
          {mode === "clock" ? (
            <>
              <Clock className="h-3 w-3" />
              Mostrar reloj
            </>
          ) : (
            <>
              <Timer className="h-3 w-3" />
              Iniciar
            </>
          )}
        </Button>
      </div>
    </form>
  );
};
