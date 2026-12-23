import React, { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Copy,
  CopyPlus,
  EyeOff,
  MoreVertical,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { applySlideLineFormatting } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls } from "@/features/projector/ProjectionStyleControls";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination } from "@/components/ui/table-pagination";
import { openContextMenu } from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Alert, PresentationSlide } from "@/types/models";

export const AlertsWorkspace: React.FC = () => {
  const { selectedAlertUuid, setSelectedAlertUuid } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const {
    slides: liveSlides,
    slideIndex: liveIndex,
    source: liveSource,
    panicMode,
    preferences,
    projectorOpen,
    stageOpen,
    maxCharsPerLine,
    maxLinesPerSlide,
    scrollRatio,
    projectSlides,
    setDisplayStatus,
    broadcastNow,
    prevSlide,
    nextSlide,
    clearScreen,
    setScrollRatio,
  } = useProjectionStore();
  const livePayload = useLiveProjectionPayload();

  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [isComposingNew, setIsComposingNew] = useState(false);

  const [draftTitle, setDraftTitle] = useState("");
  const [draftText, setDraftText] = useState("");
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const loadAlerts = async () => {
    try {
      const list = await api.listAlerts();
      setAlerts(list);
    } catch (err) {
      showErrorDialog("Error al cargar alertas", err);
    }
  };

  useEffect(() => {
    void loadAlerts();
  }, []);

  // Sync external navigation to a specific alert (e.g. from Setlists)
  useEffect(() => {
    if (!selectedAlertUuid) return;
    const found = alerts.find((a) => a.uuid === selectedAlertUuid);
    if (found) {
      setSelectedUuid(found.uuid);
      setIsComposingNew(false);
      setDraftTitle(found.title);
      setDraftText(found.text);
      setPreviewSlideIndex(0);
      setSelectedAlertUuid(null);
    }
  }, [selectedAlertUuid, alerts]);

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.uuid === selectedUuid) ?? null,
    [alerts, selectedUuid]
  );

  const hasActiveEditor = isComposingNew || selectedAlert !== null;

  const [alertPage, setAlertPage] = useState(1);
  const alertPageSize = 15;

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter(
      (a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q)
    );
  }, [alerts, searchQuery]);

  useEffect(() => {
    setAlertPage(1);
  }, [searchQuery]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filteredAlerts.length / alertPageSize));
    if (alertPage > totalPages) setAlertPage(totalPages);
  }, [filteredAlerts.length, alertPage, alertPageSize]);

  const paginatedAlerts = useMemo(() => {
    const start = (alertPage - 1) * alertPageSize;
    return filteredAlerts.slice(start, start + alertPageSize);
  }, [filteredAlerts, alertPage, alertPageSize]);

  const alertsInternalStyle = useMemo(
    () => resolveModuleStyle(preferences, "alerts", "internal"),
    [preferences]
  );
  const alertsProjectorStyle = useMemo(
    () => resolveModuleStyle(preferences, "alerts", "projector"),
    [preferences]
  );
  const enforceMaxChars =
    alertsInternalStyle.enforceMaxCharsPerLine ||
    (projectorOpen && alertsProjectorStyle.enforceMaxCharsPerLine);
  const splitLongSlides =
    alertsInternalStyle.splitLongSlides ||
    (projectorOpen && alertsProjectorStyle.splitLongSlides);

  const buildAlertSlides = (idBase: string, title: string, text: string): PresentationSlide[] => {
    const cleanTitle = title.trim() || "Alerta";
    const cleanText = text.trim();
    if (!cleanText) return [];
    const base: PresentationSlide[] = [
      {
        id: `alert-${idBase}`,
        kind: "alert",
        section: cleanTitle,
        title: cleanTitle,
        text: cleanText,
      },
    ];
    return applySlideLineFormatting(base, {
      enforceMaxCharsPerLine: enforceMaxChars,
      maxCharsPerLine,
      splitLongSlides,
      maxLinesPerSlide,
    });
  };

  const draftSlides = useMemo(
    () => buildAlertSlides(selectedUuid ?? "draft", draftTitle, draftText),
    [
      selectedUuid,
      draftTitle,
      draftText,
      enforceMaxChars,
      maxCharsPerLine,
      splitLongSlides,
      maxLinesPerSlide,
    ]
  );

  useEffect(() => {
    setPreviewSlideIndex((idx) =>
      draftSlides.length === 0 ? 0 : Math.min(idx, draftSlides.length - 1)
    );
  }, [draftSlides.length]);

  const isThisAlertLive =
    projectorOpen &&
    liveSource === "alert" &&
    panicMode === "normal" &&
    draftSlides.length > 0 &&
    liveSlides[0]?.id === draftSlides[0]?.id;

  const alertPreviewPayload = useMemo(() => {
    const clampedIdx = Math.max(0, Math.min(previewSlideIndex, Math.max(0, draftSlides.length - 1)));
    if (isThisAlertLive) {
      return {
        ...livePayload,
        currentSlide: draftSlides[Math.min(liveIndex, draftSlides.length - 1)] ?? livePayload.currentSlide,
        nextSlide: draftSlides[Math.min(liveIndex, draftSlides.length - 1) + 1] ?? null,
        totalSlides: draftSlides.length,
        songTitle: draftTitle.trim() || "Alerta",
      };
    }
    return {
      ...livePayload,
      source: "alert" as const,
      panicMode: "normal" as const,
      slideIndex: clampedIdx,
      totalSlides: draftSlides.length,
      currentSlide: draftSlides[clampedIdx] ?? null,
      nextSlide: draftSlides[clampedIdx + 1] ?? null,
      songTitle: draftTitle.trim() || "Alerta",
      songTone: null,
    };
  }, [isThisAlertLive, livePayload, liveIndex, previewSlideIndex, draftSlides, draftTitle]);

  const handleSelectAlert = (alert: Alert) => {
    setSelectedUuid(alert.uuid);
    setIsComposingNew(false);
    setDraftTitle(alert.title);
    setDraftText(alert.text);
    setPreviewSlideIndex(0);
  };

  const handleNewAlert = () => {
    setSelectedUuid(null);
    setIsComposingNew(true);
    setDraftTitle("");
    setDraftText("");
    setPreviewSlideIndex(0);
  };

  const handleCloseEditor = () => {
    const projState = useProjectionStore.getState();
    const closingIdPrefix = `alert-${selectedUuid ?? "draft"}`;
    const isProjectedAlert =
      projState.source === "alert" &&
      (isThisAlertLive ||
        projState.slides[0]?.id === closingIdPrefix ||
        projState.slides[0]?.id?.startsWith(`${closingIdPrefix}::`));
    if (isProjectedAlert) {
      projState.clearScreen();
    }
    setSelectedUuid(null);
    setIsComposingNew(false);
    setDraftTitle("");
    setDraftText("");
    setPreviewSlideIndex(0);
  };

  const requestCloseEditor = async () => {
    if (!hasActiveEditor) return;
    const alertLabel = draftTitle.trim() || "Nueva alerta";
    const ok = await confirmAction({
      title: "¿Cerrar alerta?",
      description: `Se cerrará "${alertLabel}"${
        isThisAlertLive ? " y se quitará del visor externo." : "."
      }`,
      confirmLabel: "Cerrar alerta",
      cancelLabel: "Seguir editando",
      variant: "destructive",
    });
    if (ok) {
      handleCloseEditor();
    }
  };

  useEffect(() => {
    const onCloseActiveItem = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab !== "alerts" || !hasActiveEditor) return;
      void requestCloseEditor();
    };
    window.addEventListener("himnario:close-active-item", onCloseActiveItem);
    return () => window.removeEventListener("himnario:close-active-item", onCloseActiveItem);
  }, [hasActiveEditor, draftTitle, isThisAlertLive, selectedUuid]);

  const handleProjectNow = async (override?: { id: string; title: string; text: string }) => {
    const targetTitle = override ? override.title : draftTitle;
    const targetText = override ? override.text : draftText;
    const targetId = override ? override.id : (selectedUuid ?? "draft");
    const slides = buildAlertSlides(targetId, targetTitle, targetText);
    if (slides.length === 0) {
      showErrorDialog("Alerta vacía", "Escribe el mensaje de la alerta antes de proyectar.");
      return;
    }
    projectSlides("alert", slides, 0, {
      songTitle: targetTitle.trim() || "Alerta",
      songTone: null,
    });

    try {
      const [actualProj, actualStage] = await api
        .getDisplayWindowsStatus()
        .catch(() => [projectorOpen, stageOpen] as [boolean, boolean]);
      if (!actualProj) {
        await api.openProjectorWindow(preferences.projectorMonitor, true);
        setDisplayStatus(true, actualStage);
        window.setTimeout(() => broadcastNow(), 350);
      }
    } catch (err) {
      showErrorDialog("No se pudo abrir el visor externo", err);
    }
  };

  const handleSaveAlert = async (saveAsNew = false) => {
    const cleanTitle = draftTitle.trim();
    const cleanText = draftText.trim();
    if (!cleanTitle || !cleanText) {
      showErrorDialog("Campos incompletos", "Ingresa tanto el título como el texto de la alerta.");
      return;
    }
    setSaving(true);
    try {
      const saved = await api.saveAlert({
        uuid: saveAsNew ? null : selectedUuid,
        title: cleanTitle,
        text: cleanText,
      });
      setAlerts((prev) => {
        const without = prev.filter((a) => a.uuid !== saved.uuid);
        return [saved, ...without];
      });
      setSelectedUuid(saved.uuid);
      setIsComposingNew(false);
      notifySuccess(
        saveAsNew || !selectedUuid ? "Alerta guardada" : "Alerta actualizada",
        `"${saved.title}" quedó guardada.`
      );
    } catch (err) {
      showErrorDialog("No se pudo guardar la alerta", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAlert = async (alert: Alert) => {
    const ok = await confirmAction({
      title: `¿Eliminar alerta "${alert.title}"?`,
      description: "Esta alerta se eliminará permanentemente de la lista.",
      confirmLabel: "Eliminar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteAlert(alert.uuid);
      setAlerts((prev) => prev.filter((a) => a.uuid !== alert.uuid));
      if (selectedUuid === alert.uuid) {
        handleCloseEditor();
      }
      notifySuccess("Alerta eliminada", `"${alert.title}" fue eliminada.`);
    } catch (err) {
      showErrorDialog("No se pudo eliminar la alerta", err);
    }
  };

  const handleDuplicateAlert = (alert: Alert) => {
    setSelectedUuid(null);
    setIsComposingNew(true);
    setDraftTitle(`${alert.title} (copia)`);
    setDraftText(alert.text);
    setPreviewSlideIndex(0);
  };

  const isDirty =
    selectedAlert !== null &&
    (draftTitle.trim() !== selectedAlert.title || draftText.trim() !== selectedAlert.text);

  const activeSlidePos = isThisAlertLive ? liveIndex : previewSlideIndex;

  return (
    <div className="page-shell">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
      {/* LEFT ISLAND: Saved Alerts List */}
      <Card className="h-full flex flex-col">
        <CardHeader className="h-[56px] py-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="h-4 w-4 text-primary shrink-0" />
            <CardTitle className="truncate">Alertas</CardTitle>
            <Badge variant="secondary" className="text-[10px] shrink-0">
              {alerts.length}
            </Badge>
          </div>
          <RoundIconButton
            size="sm"
            active
            tone="primary"
            title="Nueva alerta"
            aria-label="Nueva alerta"
            onClick={handleNewAlert}
          >
            <Plus className="h-3.5 w-3.5" />
          </RoundIconButton>
        </CardHeader>

        <div className="px-3.5 py-2.5 shrink-0">
          <Input
            data-global-search="true"
            leftIcon={<Search />}
            rightAddon={
              <InputGroupAddon align="inline-end">
                <ShortcutKbd combo={focusSearchShortcut} />
              </InputGroupAddon>
            }
            groupClassName="w-full rounded-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar alertas..."
            className="h-8 text-xs"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {filteredAlerts.length === 0 ? (
            <div className="h-full flex items-center justify-center p-3">
              <EmptyState
                compact
                icon={searchQuery.trim() ? <Search className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                title={searchQuery.trim() ? "Sin resultados" : "Sin alertas guardadas"}
                description={
                  searchQuery.trim()
                    ? `No se encontraron alertas que coincidan con "${searchQuery.trim()}".`
                    : "Crea tu primera alerta personalizada para proyectarla cuando la necesites."
                }
                action={
                  searchQuery.trim() ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setSearchQuery("")}
                    >
                      Limpiar búsqueda
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outlinePrimary"
                      className="h-7 text-[11px]"
                      onClick={handleNewAlert}
                    >
                      <Plus className="h-3.5 w-3.5" /> Nueva alerta
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            paginatedAlerts.map((alert) => {
              const active = !isComposingNew && selectedUuid === alert.uuid;
              const isLive =
                projectorOpen &&
                liveSource === "alert" &&
                panicMode === "normal" &&
                liveSlides[0]?.id?.startsWith(`alert-${alert.uuid}`);
              return (
                <div
                  key={alert.uuid}
                  onClick={() => handleSelectAlert(alert)}
                  onDoubleClick={() => {
                    handleSelectAlert(alert);
                    handleProjectNow({ id: alert.uuid, title: alert.title, text: alert.text });
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectAlert(alert);
                    }
                  }}
                  onContextMenu={(e) =>
                    openContextMenu(
                      e,
                      [
                        {
                          label: "Abrir alerta",
                          icon: <Bell />,
                          onSelect: () => handleSelectAlert(alert),
                        },
                        {
                          label: "Proyectar ahora",
                          icon: <Send />,
                          onSelect: () => {
                            handleSelectAlert(alert);
                            handleProjectNow({
                              id: alert.uuid,
                              title: alert.title,
                              text: alert.text,
                            });
                          },
                        },
                        { type: "separator" },
                        {
                          label: "Duplicar alerta",
                          icon: <CopyPlus />,
                          onSelect: () => handleDuplicateAlert(alert),
                        },
                        {
                          label: "Copiar texto",
                          icon: <Copy />,
                          onSelect: async () => {
                            try {
                              await navigator.clipboard.writeText(`${alert.title}\n${alert.text}`);
                              notifySuccess("Alerta copiada", `"${alert.title}" copiada al portapapeles.`);
                            } catch {
                              // ignore
                            }
                          },
                        },
                        { type: "separator" },
                        {
                          label: "Eliminar alerta",
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => void handleDeleteAlert(alert),
                        },
                      ],
                      alert.title
                    )
                  }
                  className={`group rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-start justify-between gap-2 border ${
                    active
                      ? "bg-primary/15 border-primary/35 shadow-sm"
                      : "border-transparent hover:bg-accent/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">{alert.title}</span>
                      {isLive && (
                        <Badge className="text-[9px] px-1.5 py-0 bg-emerald-500 text-white shrink-0">
                          AL AIRE
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5 leading-snug">
                      {alert.text}
                    </p>
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      title="Proyectar alerta ahora"
                      onClick={() => {
                        handleSelectAlert(alert);
                        handleProjectNow({ id: alert.uuid, title: alert.title, text: alert.text });
                      }}
                    >
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Más opciones"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            handleSelectAlert(alert);
                            handleProjectNow({
                              id: alert.uuid,
                              title: alert.title,
                              text: alert.text,
                            });
                          }}
                        >
                          <Send className="h-3.5 w-3.5 mr-2" /> Proyectar ahora
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleDuplicateAlert(alert)}>
                          <CopyPlus className="h-3.5 w-3.5 mr-2" /> Duplicar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onSelect={() => void handleDeleteAlert(alert)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-2" /> Eliminar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <TablePagination
          totalItems={filteredAlerts.length}
          page={alertPage}
          pageSize={alertPageSize}
          onPageChange={setAlertPage}
          compact
        />
      </Card>

      {/* CENTER/RIGHT UNIFIED ISLAND: Local Visor + Alert Editor */}
      {!hasActiveEditor ? (
        <div className="h-full min-h-0 flex items-center justify-center">
          <EmptyState
            icon={<Bell className="h-7 w-7" />}
            title="Ninguna alerta abierta"
            description="Selecciona una alerta del listado izquierdo o crea un aviso personalizado para proyectarlo en el visor externo."
            action={
              <Button size="sm" variant="outlinePrimary" onClick={handleNewAlert}>
                <Plus className="h-4 w-4" /> Nueva alerta
              </Button>
            }
          />
        </div>
      ) : (
        <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)] overflow-hidden">
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
          <CardHeader className="h-[56px] py-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <CardTitle className="truncate">
                  {draftTitle.trim() || "Nueva alerta"}
                </CardTitle>
                <div className="text-[10.5px] text-muted-foreground truncate">
                  Proyección en visor interno y externo (sin retorno)
                </div>
              </div>
              <Badge
                variant={isThisAlertLive ? "default" : "secondary"}
                className={`shrink-0 text-[10px] ${
                  isThisAlertLive ? "bg-emerald-600 text-white" : ""
                }`}
              >
                {isThisAlertLive ? "AL AIRE" : "VISTA PREVIA"}
              </Badge>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isThisAlertLive && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={clearScreen}
                >
                  <EyeOff className="h-3.5 w-3.5" /> Quitar de pantalla
                </Button>
              )}

              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                title="Cerrar alerta"
                onClick={() => void requestCloseEditor()}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

            {/* LEFT/CENTER: Edge-to-edge Local Visor + Quick Style Controls (identical to Hymnal & Bible) */}
            <div className="flex-1 min-h-0 overflow-y-auto text-xs">
              <LocalVisorStage
                mode="alerts"
                payload={alertPreviewPayload}
                scrollRatio={scrollRatio}
                onScrollRatioChange={setScrollRatio}
                interactiveScroll={!alertsInternalStyle.wordWrap}
                canPrev={activeSlidePos > 0}
                canNext={activeSlidePos + 1 < draftSlides.length}
                canRestart={activeSlidePos > 0}
                onPrev={() => {
                  if (isThisAlertLive) prevSlide();
                  else setPreviewSlideIndex((i) => Math.max(0, i - 1));
                }}
                onRestart={() => {
                  if (isThisAlertLive) {
                    projectSlides("alert", draftSlides, 0, {
                      songTitle: draftTitle.trim() || "Alerta",
                      songTone: null,
                    });
                  } else {
                    setPreviewSlideIndex(0);
                  }
                }}
                onNext={() => {
                  if (isThisAlertLive) nextSlide();
                  else
                    setPreviewSlideIndex((i) =>
                      Math.min(Math.max(0, draftSlides.length - 1), i + 1)
                    );
                }}
                copyText={draftText}
                isFavorite={false}
                canFavorite={false}
                onToggleFavorite={() => {}}
                counterLabel={
                  draftSlides.length > 0
                    ? `${activeSlidePos + 1}/${draftSlides.length}`
                    : undefined
                }
              />

              <div className="p-4 space-y-4">
                <ProjectionStyleControls context="alerts" />
              </div>
            </div>
          </div>

          {/* RIGHT: Full-height contrasting side pane */}
          <div className="h-full min-h-0 flex flex-col overflow-hidden surface-side-pane">
              <div className="h-[56px] px-3.5 flex items-center justify-end gap-2 shrink-0">
                {isDirty && (
                  <Badge variant="outline" className="text-[10px]">
                    Sin guardar
                  </Badge>
                )}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-4 space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="alert-title" className="text-xs">
                    Título *
                  </Label>
                  <Input
                    id="alert-title"
                    leftIcon={<Bell />}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Ej. Silenciar teléfonos, Vehículo..."
                  />
                </div>

                <div className="space-y-1.5 flex-1 flex flex-col">
                  <Label htmlFor="alert-text" className="text-xs">
                    Texto personalizado *
                  </Label>
                  <Textarea
                    id="alert-text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Escribe aquí el mensaje que aparecerá en pantalla..."
                    className="min-h-[120px] text-xs leading-relaxed resize-y"
                  />
                  <p className="text-[10.5px] text-muted-foreground">
                    Los cambios se reflejan al instante en el visor interno. Presiona{" "}
                    <span className="font-semibold text-foreground">Proyectar</span> para enviar al
                    visor externo.
                  </p>
                </div>
              </div>

              <div className="p-3.5 space-y-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="w-full h-8 text-xs"
                  disabled={draftSlides.length === 0}
                  onClick={() => handleProjectNow()}
                >
                  <Send className="h-3.5 w-3.5" />
                  {isThisAlertLive ? "Actualizar en pantalla" : "Proyectar al visor externo"}
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    className="flex-1 h-8 text-xs"
                    disabled={saving || !draftTitle.trim() || !draftText.trim()}
                    onClick={() => void handleSaveAlert(false)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving
                      ? "Guardando..."
                      : selectedUuid
                        ? "Guardar cambios"
                        : "Guardar alerta"}
                  </Button>

                  {selectedUuid && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs shrink-0"
                      title="Guardar como una alerta nueva"
                      disabled={saving || !draftTitle.trim() || !draftText.trim()}
                      onClick={() => void handleSaveAlert(true)}
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
          </div>
        </Card>
      )}
      </div>
    </div>
  );
};
