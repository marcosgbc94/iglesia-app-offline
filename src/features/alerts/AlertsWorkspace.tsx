import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  EyeOff,
  Film,
  Image as ImageIcon,
  LocateFixed,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api } from "@/lib/tauriApi";
import { applySlideLineFormatting } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls } from "@/features/projector/ProjectionStyleControls";
import {
  createMediaItemFromFile,
  createMediaItemFromPath,
  IMAGE_EXTENSIONS,
  isPdfFileName,
  PDF_EXTENSIONS,
  revokeMediaItem,
  VIDEO_EXTENSIONS,
  type EphemeralMediaItem,
} from "@/features/alerts/mediaChannelUtils";
import { renderPdfBytesToSlides } from "@/features/alerts/pdfSlideLoader";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { EmptyState } from "@/components/ui/empty-state";
import { Slider } from "@/components/ui/slider";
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
  const { activeTab, selectedAlertUuid, setSelectedAlertUuid, setViewProgress, setBreadcrumbSubLabel } =
    useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const {
    slides: liveSlides,
    slideIndex: liveIndex,
    source: liveSource,
    panicMode,
    preferences,
    projectorOpen,
    stageOpen,
    playMediaOnAllVisors,
    mediaOverlay,
    maxCharsPerLine,
    maxLinesPerSlide,
    scrollRatio,
    projectSlides,
    setMediaOverlay,
    updateMediaOverlay,
    clearMediaOverlay,
    setDisplayStatus,
    broadcastNow,
    prevSlide,
    nextSlide,
    clearScreen,
    setScrollRatio,
  } = useProjectionStore();
  const livePayload = useLiveProjectionPayload();

  const [channelMode, setChannelMode] = useState<"alerts" | "media">("alerts");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [isComposingNew, setIsComposingNew] = useState(false);

  const [draftTitle, setDraftTitle] = useState("");
  const [draftText, setDraftText] = useState("");
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  // Ephemeral in-memory multimedia playback channel (never persisted to DB or disk)
  const [mediaItems, setMediaItems] = useState<EphemeralMediaItem[]>([]);
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const [mediaFit, setMediaFit] = useState<"contain" | "cover">("contain");
  const [mediaLoop, setMediaLoop] = useState(false);
  const [mediaZoom, setMediaZoom] = useState(1);
  const [mediaPanX, setMediaPanX] = useState(0);
  const [mediaPanY, setMediaPanY] = useState(0);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const mediaItemsRef = useRef<EphemeralMediaItem[]>([]);
  mediaItemsRef.current = mediaItems;

  useEffect(() => {
    return () => {
      for (const item of mediaItemsRef.current) {
        revokeMediaItem(item);
      }
    };
  }, []);

  const appendMediaPaths = async (paths: string[]) => {
    const added: EphemeralMediaItem[] = [];
    const pdfPaths: string[] = [];
    for (const p of paths) {
      if (isPdfFileName(p)) {
        pdfPaths.push(p);
      } else {
        const item = createMediaItemFromPath(p);
        if (item) added.push(item);
      }
    }

    if (added.length > 0) {
      setMediaItems((prev) => [...prev, ...added]);
      setSelectedMediaId((prev) => prev ?? added[0].id);
      setChannelMode("media");
    }

    if (pdfPaths.length > 0) {
      setChannelMode("media");
      setLoadingPdf(true);
      try {
        let totalPdfSlides = 0;
        let firstPdfSlideId: string | null = null;
        for (const pdfPath of pdfPaths) {
          const bytes = await readFile(pdfPath);
          const fileName = pdfPath.replace(/\\/g, "/").split("/").pop() || "Presentación.pdf";
          const { items: pdfSlides, truncated, totalPages } = await renderPdfBytesToSlides(
            bytes,
            fileName
          );
          if (pdfSlides.length > 0) {
            if (!firstPdfSlideId) firstPdfSlideId = pdfSlides[0].id;
            totalPdfSlides += pdfSlides.length;
            setMediaItems((prev) => [...prev, ...pdfSlides]);
          }
          if (truncated) {
            notifySuccess(
              "PDF cargado parcialmente",
              `Se cargaron las primeras ${pdfSlides.length} de ${totalPages} páginas de "${fileName}" para cuidar la memoria.`
            );
          }
        }
        if (firstPdfSlideId && added.length === 0) {
          setSelectedMediaId((prev) => prev ?? firstPdfSlideId);
        }
        if (totalPdfSlides > 0) {
          notifySuccess(
            "PDF listo para proyectar",
            `${totalPdfSlides} página${totalPdfSlides === 1 ? "" : "s"} añadida${totalPdfSlides === 1 ? "" : "s"} a la galería temporal.`
          );
        }
      } catch (err) {
        showErrorDialog("No se pudo leer el archivo PDF", err);
      } finally {
        setLoadingPdf(false);
      }
    } else if (added.length > 0) {
      notifySuccess(
        "Multimedia cargada",
        added.length === 1
          ? `"${added[0].name}" lista para proyectar.`
          : `${added.length} archivos listos en la galería temporal.`
      );
    }
  };

  const handlePickMediaFiles = async () => {
    try {
      const selected = await openFileDialog({
        multiple: true,
        title: "Seleccionar imágenes, videos o PDF para proyectar",
        filters: [
          {
            name: "Imágenes, Videos y PDF",
            extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS, ...PDF_EXTENSIONS],
          },
          { name: "Presentaciones PDF", extensions: [...PDF_EXTENSIONS] },
          { name: "Imágenes", extensions: [...IMAGE_EXTENSIONS] },
          { name: "Videos", extensions: [...VIDEO_EXTENSIONS] },
        ],
      });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      await appendMediaPaths(paths);
    } catch (err) {
      showErrorDialog("No se pudieron cargar los archivos", err);
    }
  };

  // Native Tauri drag-and-drop listener when on the Alerts & Media tab
  useEffect(() => {
    if (activeTab !== "alerts") {
      setIsDraggingOver(false);
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (disposed) return;
        const type = event.payload.type;
        if (type === "enter" || type === "over") {
          setIsDraggingOver(true);
        } else if (type === "leave") {
          setIsDraggingOver(false);
        } else if (type === "drop") {
          setIsDraggingOver(false);
          const paths = event.payload.paths ?? [];
          if (paths.length > 0) {
            void appendMediaPaths(paths);
          }
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [activeTab]);

  const handleHtmlDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;
    const added: EphemeralMediaItem[] = [];
    const pdfFiles: File[] = [];
    for (const file of files) {
      if (isPdfFileName(file.name)) {
        pdfFiles.push(file);
      } else {
        const item = createMediaItemFromFile(file);
        if (item) added.push(item);
      }
    }
    if (added.length > 0) {
      setMediaItems((prev) => [...prev, ...added]);
      setSelectedMediaId((prev) => prev ?? added[0].id);
      setChannelMode("media");
    }
    if (pdfFiles.length > 0) {
      setChannelMode("media");
      setLoadingPdf(true);
      try {
        for (const pf of pdfFiles) {
          const buf = new Uint8Array(await pf.arrayBuffer());
          const { items: pdfSlides } = await renderPdfBytesToSlides(buf, pf.name);
          if (pdfSlides.length > 0) {
            setMediaItems((prev) => [...prev, ...pdfSlides]);
            setSelectedMediaId((prev) => prev ?? pdfSlides[0].id);
          }
        }
      } catch (err) {
        showErrorDialog("No se pudo leer el archivo PDF", err);
      } finally {
        setLoadingPdf(false);
      }
    }
  };

  const selectedMediaIndex = useMemo(
    () => mediaItems.findIndex((m) => m.id === selectedMediaId),
    [mediaItems, selectedMediaId]
  );
  const selectedMedia = selectedMediaIndex >= 0 ? mediaItems[selectedMediaIndex] : null;

  const isChannelLive = Boolean(
    mediaOverlay &&
      mediaOverlay.songUuid.startsWith("channel:") &&
      panicMode === "normal"
  );

  const isSelectedMediaLive = Boolean(
    selectedMedia &&
      mediaOverlay &&
      mediaOverlay.songUuid === `channel:${selectedMedia.id}` &&
      panicMode === "normal"
  );

  const handleSelectMediaItem = (item: EphemeralMediaItem) => {
    setSelectedMediaId(item.id);
    setMediaPanX(0);
    setMediaPanY(0);
    if (isChannelLive) {
      void handleProjectMedia(item, true, { panX: 0, panY: 0 });
    }
  };

  const handleProjectMedia = async (
    item: EphemeralMediaItem,
    autoPlay = true,
    override?: { zoom?: number; panX?: number; panY?: number }
  ) => {
    let extOpen = useProjectionStore.getState().projectorOpen;
    if (!extOpen) {
      try {
        await api.openProjectorWindow(preferences.projectorMonitor, true);
        setDisplayStatus(true, stageOpen);
        extOpen = true;
        window.setTimeout(() => broadcastNow(), 350);
      } catch {
        // Keep internal preview if external projector cannot open
      }
    }
    projectSlides(
      "alert",
      [
        {
          id: `media-${item.id}`,
          kind: "alert",
          section: item.kind === "video" ? "Video" : "Imagen",
          title: item.name,
          text: "",
        },
      ],
      0,
      { songTitle: item.name, songTone: null }
    );
    setMediaOverlay({
      songUuid: `channel:${item.id}`,
      kind: item.kind,
      url: item.url,
      label: item.name,
      playing: item.kind === "video" ? autoPlay : false,
      muted: false,
      volume: 1,
      currentTime: 0,
      seekVersion: Date.now(),
      playOnAllVisors: playMediaOnAllVisors,
      externalProjectorOpen: extOpen,
      fit: mediaFit,
      loop: mediaLoop,
      zoom: override?.zoom ?? mediaZoom,
      panX: override?.panX ?? mediaPanX,
      panY: override?.panY ?? mediaPanY,
    });
  };

  const handleRemoveMediaItem = (itemId: string) => {
    const target = mediaItems.find((m) => m.id === itemId);
    if (target) revokeMediaItem(target);
    if (mediaOverlay?.songUuid === `channel:${itemId}`) {
      clearScreen();
    }
    setMediaItems((prev) => {
      const next = prev.filter((m) => m.id !== itemId);
      if (selectedMediaId === itemId) {
        setSelectedMediaId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleClearAllMedia = () => {
    for (const item of mediaItems) {
      revokeMediaItem(item);
    }
    if (mediaOverlay?.songUuid.startsWith("channel:")) {
      clearScreen();
    }
    setMediaItems([]);
    setSelectedMediaId(null);
  };

  const handleStepMedia = (delta: -1 | 1) => {
    if (mediaItems.length === 0) return;
    const nextIdx =
      selectedMediaIndex < 0
        ? 0
        : Math.max(0, Math.min(mediaItems.length - 1, selectedMediaIndex + delta));
    const nextItem = mediaItems[nextIdx];
    if (!nextItem) return;
    setSelectedMediaId(nextItem.id);
    setMediaPanX(0);
    setMediaPanY(0);
    if (isChannelLive) {
      void handleProjectMedia(nextItem, true, { panX: 0, panY: 0 });
    }
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(3, Math.round(nextZoom * 100) / 100));
    setMediaZoom(clamped);
    if (clamped <= 1.001) {
      setMediaPanX(0);
      setMediaPanY(0);
      if (isSelectedMediaLive) updateMediaOverlay({ zoom: 1, panX: 0, panY: 0 });
    } else if (isSelectedMediaLive) {
      updateMediaOverlay({ zoom: clamped });
    }
  };

  const nudgePan = (dx: number, dy: number) => {
    const maxOffset = Math.min(50, Math.round((mediaZoom - 1) * 35));
    const nextX = Math.max(-maxOffset, Math.min(maxOffset, mediaPanX + dx));
    const nextY = Math.max(-maxOffset, Math.min(maxOffset, mediaPanY + dy));
    setMediaPanX(nextX);
    setMediaPanY(nextY);
    if (isSelectedMediaLive) {
      updateMediaOverlay({ panX: nextX, panY: nextY });
    }
  };

  const resetPan = () => {
    setMediaPanX(0);
    setMediaPanY(0);
    if (isSelectedMediaLive) {
      updateMediaOverlay({ panX: 0, panY: 0 });
    }
  };

  const mediaPreviewPayload = useMemo(() => {
    if (!selectedMedia) return livePayload;
    if (isSelectedMediaLive) return livePayload;
    return {
      ...livePayload,
      source: "alert" as const,
      panicMode: "normal" as const,
      slideIndex: 0,
      totalSlides: 1,
      currentSlide: {
        id: `preview-media-${selectedMedia.id}`,
        kind: "alert" as const,
        section: selectedMedia.kind === "video" ? "Video" : "Imagen",
        title: selectedMedia.name,
        text: "",
      },
      nextSlide: null,
      songTitle: selectedMedia.name,
      songTone: null,
      mediaOverlay: {
        songUuid: `preview:${selectedMedia.id}`,
        kind: selectedMedia.kind,
        url: selectedMedia.url,
        label: selectedMedia.name,
        playing: false,
        muted: true,
        volume: 1,
        currentTime: 0,
        seekVersion: 0,
        playOnAllVisors: true,
        externalProjectorOpen: false,
        fit: mediaFit,
        loop: mediaLoop,
        zoom: mediaZoom,
        panX: mediaPanX,
        panY: mediaPanY,
      },
    };
  }, [
    selectedMedia,
    isSelectedMediaLive,
    livePayload,
    mediaFit,
    mediaLoop,
    mediaZoom,
    mediaPanX,
    mediaPanY,
  ]);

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
      setChannelMode("alerts");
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

  useEffect(() => {
    if (activeTab !== "alerts") return;
    if (selectedMedia) {
      setBreadcrumbSubLabel({ tab: "alerts", label: selectedMedia.name });
    } else if (selectedAlert) {
      setBreadcrumbSubLabel({ tab: "alerts", label: selectedAlert.title });
    } else if (isComposingNew) {
      setBreadcrumbSubLabel({ tab: "alerts", label: "Nueva alerta" });
    } else {
      setBreadcrumbSubLabel(null);
    }
  }, [activeTab, selectedMedia?.id, selectedMedia?.name, selectedAlert?.uuid, selectedAlert?.title, isComposingNew, setBreadcrumbSubLabel]);

  useEffect(() => {
    if (activeTab !== "alerts") return;
    if (selectedMedia && mediaItems.length > 0 && selectedMediaIndex >= 0) {
      setViewProgress({
        tab: "alerts",
        current: selectedMediaIndex + 1,
        total: mediaItems.length,
      });
    } else if (selectedAlert && alerts.length > 0) {
      const idx = alerts.findIndex((a) => a.uuid === selectedAlert.uuid);
      setViewProgress(
        idx >= 0 ? { tab: "alerts", current: idx + 1, total: alerts.length } : null
      );
    } else {
      setViewProgress(null);
    }
  }, [
    activeTab,
    selectedMedia?.id,
    selectedMediaIndex,
    mediaItems.length,
    selectedAlert?.uuid,
    alerts,
    setViewProgress,
  ]);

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
        mediaOverlay: null,
        currentSlide: draftSlides[Math.min(liveIndex, draftSlides.length - 1)] ?? livePayload.currentSlide,
        nextSlide: draftSlides[Math.min(liveIndex, draftSlides.length - 1) + 1] ?? null,
        totalSlides: draftSlides.length,
        songTitle: draftTitle.trim() || "Alerta",
      };
    }
    return {
      ...livePayload,
      mediaOverlay: null,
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
    <div
      className="page-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleHtmlDrop}
    >
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
      {/* LEFT ISLAND: Multipurpose Alerts + Ephemeral Media Gallery */}
      <Card
        className={`h-full flex flex-col transition-all ${
          isDraggingOver ? "ring-2 ring-primary border-primary" : ""
        }`}
      >
        <CardHeader className="h-[56px] py-0">
          <div className="flex items-center gap-2 min-w-0">
            {channelMode === "alerts" ? (
              <Bell className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <Film className="h-4 w-4 text-primary shrink-0" />
            )}
            <CardTitle className="truncate">
              {channelMode === "alerts" ? "Alertas" : "Multimedia"}
            </CardTitle>
            <Badge variant="secondary" className="text-[10px] shrink-0 tabular-nums">
              {channelMode === "alerts" ? alerts.length : mediaItems.length}
            </Badge>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {channelMode === "media" && mediaItems.length > 0 && (
              <RoundIconButton
                size="sm"
                tone="destructive"
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/15"
                title="Vaciar galería temporal"
                aria-label="Vaciar galería temporal"
                onClick={handleClearAllMedia}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </RoundIconButton>
            )}
            <RoundIconButton
              size="sm"
              active
              tone="primary"
              title={channelMode === "alerts" ? "Nueva alerta" : "Agregar imágenes o videos"}
              aria-label={channelMode === "alerts" ? "Nueva alerta" : "Agregar imágenes o videos"}
              onClick={() => {
                if (channelMode === "alerts") handleNewAlert();
                else void handlePickMediaFiles();
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </RoundIconButton>
          </div>
        </CardHeader>

        {/* Channel Mode Switcher: Alertas | Multimedia */}
        <div className="px-3.5 pt-1 pb-2 shrink-0">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1">
            <button
              type="button"
              onClick={() => setChannelMode("alerts")}
              className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                channelMode === "alerts"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bell className="h-3 w-3" />
              <span>Alertas</span>
            </button>
            <button
              type="button"
              onClick={() => setChannelMode("media")}
              className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                channelMode === "media"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Film className="h-3 w-3" />
              <span>Multimedia</span>
              {mediaItems.length > 0 && (
                <span className="text-[10px] opacity-80 tabular-nums">({mediaItems.length})</span>
              )}
            </button>
          </div>
        </div>

        {channelMode === "alerts" ? (
        <>
        <div className="px-3.5 pb-2.5 shrink-0">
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
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onSelect={() => handleSelectAlert(alert)}>
                          <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Abrir alerta</span>
                        </DropdownMenuItem>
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
                          <Send className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Proyectar ahora</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => handleDuplicateAlert(alert)}>
                          <CopyPlus className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Duplicar alerta</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={async () => {
                            try {
                              await navigator.clipboard.writeText(`${alert.title}\n${alert.text}`);
                              notifySuccess("Alerta copiada", `"${alert.title}" copiada al portapapeles.`);
                            } catch {
                              // ignore
                            }
                          }}
                        >
                          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Copiar texto</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive focus:bg-destructive/10"
                          onSelect={() => void handleDeleteAlert(alert)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Eliminar alerta</span>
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
        </>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Ephemeral Drop Hint */}
            <div className="px-3.5 pb-2 shrink-0">
              <button
                type="button"
                onClick={() => void handlePickMediaFiles()}
                className={`w-full rounded-xl border border-dashed px-3 py-2.5 text-center transition-colors ${
                  isDraggingOver
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border/80 bg-muted/25 hover:border-primary/50 hover:bg-accent/40 text-muted-foreground"
                }`}
              >
                <div className="flex items-center justify-center gap-2 text-xs font-medium text-foreground">
                  <Upload className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {loadingPdf
                      ? "Procesando páginas del PDF..."
                      : "Arrastra o selecciona fotos, videos o PDF"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Canal temporal: no copia ni guarda archivos en el disco
                </p>
              </button>
            </div>

            {/* Lightweight 2-column Media Gallery (zero background video decoders) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
              {mediaItems.length === 0 ? (
                <div className="h-full flex items-center justify-center p-3">
                  <EmptyState
                    compact
                    icon={<ImageIcon className="h-5 w-5" />}
                    title="Galería temporal vacía"
                    description="Agrega o arrastra una o varias imágenes y videos para proyectarlos al instante."
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-[11px]"
                        onClick={() => void handlePickMediaFiles()}
                      >
                        <Plus className="h-3.5 w-3.5" /> Agregar archivos
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {mediaItems.map((item) => {
                    const isSelected = selectedMediaId === item.id;
                    const isLive =
                      mediaOverlay?.songUuid === `channel:${item.id}` &&
                      panicMode === "normal";
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectMediaItem(item)}
                        onDoubleClick={() => {
                          setSelectedMediaId(item.id);
                          setMediaPanX(0);
                          setMediaPanY(0);
                          void handleProjectMedia(item, true, { panX: 0, panY: 0 });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectMediaItem(item);
                          }
                        }}
                        className={`group relative rounded-xl border overflow-hidden cursor-pointer transition-all ${
                          isLive
                            ? "border-emerald-500 ring-2 ring-emerald-500/35"
                            : isSelected
                              ? "border-primary ring-2 ring-primary/30"
                              : "border-border/70 hover:border-primary/50"
                        }`}
                      >
                        <div className="aspect-video w-full bg-black/80 relative flex items-center justify-center overflow-hidden">
                          {item.kind === "image" ? (
                            <img
                              src={item.url}
                              alt={item.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-1 text-white/80">
                              <div className="h-8 w-8 rounded-full bg-primary/25 text-primary flex items-center justify-center">
                                <Film className="h-4 w-4" />
                              </div>
                              <span className="text-[9.5px] font-mono uppercase tracking-wider text-white/70">
                                {item.extension}
                              </span>
                            </div>
                          )}

                          {isLive && (
                            <span className="absolute top-1.5 left-1.5 rounded-full bg-emerald-500 text-white px-1.5 py-0.5 text-[9px] font-bold shadow">
                              AL AIRE
                            </span>
                          )}

                          <button
                            type="button"
                            title="Quitar de la galería"
                            aria-label={`Quitar ${item.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveMediaItem(item.id);
                            }}
                            className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-black/65 text-white/90 hover:bg-destructive opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center justify-center"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="px-2 py-1.5 bg-card flex items-center gap-1.5">
                          {item.kind === "video" ? (
                            <Film className="h-3 w-3 text-primary shrink-0" />
                          ) : (
                            <ImageIcon className="h-3 w-3 text-sky-500 shrink-0" />
                          )}
                          <span className="text-[10.5px] font-medium truncate flex-1">
                            {item.name}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* CENTER/RIGHT UNIFIED ISLAND: Alerts Editor OR Multimedia Player */}
      {channelMode === "media" ? (
        !selectedMedia ? (
          <div className="h-full min-h-0 flex items-center justify-center">
            <EmptyState
              icon={<Film className="h-7 w-7" />}
              title="Canal Multimedia listo"
              description="Agrega o arrastra imágenes y videos en el panel izquierdo para previsualizarlos y proyectarlos al instante sin ocupar espacio en la base de datos."
              action={
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={() => void handlePickMediaFiles()}
                >
                  <Upload className="h-4 w-4" /> Seleccionar archivos
                </Button>
              }
            />
          </div>
        ) : (
          <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)] overflow-hidden">
            <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
              <CardHeader className="h-[56px] py-0">
                <div className="flex items-center gap-2 min-w-0">
                  {selectedMedia.kind === "video" ? (
                    <Film className="h-4 w-4 text-primary shrink-0" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-sky-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <CardTitle className="truncate">{selectedMedia.name}</CardTitle>
                    <div className="text-[10.5px] text-muted-foreground truncate">
                      {selectedMedia.kind === "video" ? "Video temporal" : "Imagen temporal"} ·{" "}
                      {selectedMedia.extension}
                    </div>
                  </div>
                  <Badge
                    variant={isSelectedMediaLive ? "default" : "secondary"}
                    className={`shrink-0 text-[10px] ${
                      isSelectedMediaLive ? "bg-emerald-600 text-white" : ""
                    }`}
                  >
                    {isSelectedMediaLive ? "AL AIRE" : "VISTA PREVIA"}
                  </Badge>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isSelectedMediaLive && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-[11px]"
                      onClick={() => {
                        clearMediaOverlay();
                        clearScreen();
                      }}
                    >
                      <EyeOff className="h-3.5 w-3.5" /> Quitar
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="Cerrar vista previa"
                    onClick={() => {
                      if (isSelectedMediaLive) {
                        clearMediaOverlay();
                        clearScreen();
                      }
                      setSelectedMediaId(null);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>

              <div className="flex-1 min-h-0 overflow-y-auto text-xs">
                <LocalVisorStage
                  mode="alerts"
                  payload={mediaPreviewPayload}
                  canPrev={selectedMediaIndex > 0}
                  canRestart={selectedMedia.kind === "video" && isSelectedMediaLive}
                  canNext={selectedMediaIndex < mediaItems.length - 1}
                  onPrev={() => handleStepMedia(-1)}
                  onRestart={() => {
                    if (isSelectedMediaLive) {
                      updateMediaOverlay({ currentTime: 0, seekVersion: Date.now(), playing: true });
                    }
                  }}
                  onNext={() => handleStepMedia(1)}
                  isFavorite={false}
                  canFavorite={false}
                  onToggleFavorite={() => {}}
                  counterLabel={`${selectedMediaIndex + 1}/${mediaItems.length}`}
                />
              </div>
            </div>

            {/* RIGHT PANE: Full-height Multimedia Controls */}
            <div className="h-full min-h-0 flex flex-col overflow-hidden surface-side-pane">
              <div className="h-[56px] px-3.5 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Film className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-semibold truncate">Controles multimedia</span>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {selectedMediaIndex + 1}/{mediaItems.length}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-4 space-y-4">
                {/* Gallery Prev/Next */}
                {mediaItems.length > 1 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Navegación de galería</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={selectedMediaIndex <= 0}
                        onClick={() => handleStepMedia(-1)}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" /> Anterior
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={selectedMediaIndex >= mediaItems.length - 1}
                        onClick={() => handleStepMedia(1)}
                      >
                        Siguiente <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Fit mode */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Ajuste en pantalla</Label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMediaFit("contain");
                        if (isSelectedMediaLive) updateMediaOverlay({ fit: "contain" });
                      }}
                      className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                        mediaFit === "contain"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Contener (completo)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaFit("cover");
                        if (isSelectedMediaLive) updateMediaOverlay({ fit: "cover" });
                      }}
                      className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                        mediaFit === "cover"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Cubrir (llenar)
                    </button>
                  </div>
                </div>

                {/* Zoom & Pan controls (100% – 300%) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs">Zoom</Label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                        {Math.round(mediaZoom * 100)}%
                      </span>
                      {mediaZoom > 1.001 && (
                        <button
                          type="button"
                          onClick={() => applyZoom(1)}
                          className="text-[10px] font-semibold text-primary hover:underline"
                        >
                          100%
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoundIconButton
                      size="sm"
                      disabled={mediaZoom <= 1}
                      title="Alejar"
                      aria-label="Alejar"
                      onClick={() => applyZoom(mediaZoom - 0.15)}
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </RoundIconButton>
                    <Slider
                      min={100}
                      max={300}
                      step={5}
                      value={[Math.round(mediaZoom * 100)]}
                      onValueChange={([v]) => applyZoom(v / 100)}
                      className="flex-1"
                    />
                    <RoundIconButton
                      size="sm"
                      disabled={mediaZoom >= 3}
                      title="Acercar"
                      aria-label="Acercar"
                      onClick={() => applyZoom(mediaZoom + 0.15)}
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </div>

                  {/* Directional Pan D-Pad when zoomed in */}
                  {mediaZoom > 1.001 && (
                    <div className="rounded-xl border border-border/70 bg-background/50 p-2.5 flex items-center justify-between gap-3">
                      <div className="text-[10.5px] text-muted-foreground leading-snug">
                        <div className="font-semibold text-foreground">Mover encuadre</div>
                        <div>Desplaza el área ampliada en los visores.</div>
                      </div>
                      <div className="grid grid-cols-3 gap-1 shrink-0">
                        <div />
                        <RoundIconButton
                          size="sm"
                          title="Mover arriba"
                          aria-label="Mover arriba"
                          onClick={() => nudgePan(0, 8)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <div />
                        <RoundIconButton
                          size="sm"
                          title="Mover izquierda"
                          aria-label="Mover izquierda"
                          onClick={() => nudgePan(8, 0)}
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <RoundIconButton
                          size="sm"
                          active={mediaPanX !== 0 || mediaPanY !== 0}
                          tone="primary"
                          title="Centrar vista"
                          aria-label="Centrar vista"
                          onClick={resetPan}
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <RoundIconButton
                          size="sm"
                          title="Mover derecha"
                          aria-label="Mover derecha"
                          onClick={() => nudgePan(-8, 0)}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <div />
                        <RoundIconButton
                          size="sm"
                          title="Mover abajo"
                          aria-label="Mover abajo"
                          onClick={() => nudgePan(0, -8)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <div />
                      </div>
                    </div>
                  )}
                </div>

                {/* Video-specific live controls */}
                {selectedMedia.kind === "video" && (
                  <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/50 p-3">
                    <div className="text-[11px] font-semibold">Reproducción de video</div>
                    <div className="flex items-center gap-1.5">
                      <RoundIconButton
                        size="sm"
                        active={Boolean(isSelectedMediaLive && mediaOverlay?.playing)}
                        tone="primary"
                        title={
                          isSelectedMediaLive && mediaOverlay?.playing
                            ? "Pausar video"
                            : "Reproducir video"
                        }
                        onClick={() => {
                          if (!isSelectedMediaLive) {
                            void handleProjectMedia(selectedMedia, true);
                          } else {
                            updateMediaOverlay({ playing: !mediaOverlay?.playing });
                          }
                        }}
                      >
                        {isSelectedMediaLive && mediaOverlay?.playing ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        title="Reiniciar desde 0:00"
                        disabled={!isSelectedMediaLive}
                        onClick={() =>
                          updateMediaOverlay({
                            currentTime: 0,
                            seekVersion: Date.now(),
                            playing: true,
                          })
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        active={mediaLoop}
                        tone="primary"
                        title={mediaLoop ? "Desactivar bucle" : "Repetir en bucle"}
                        onClick={() => {
                          const next = !mediaLoop;
                          setMediaLoop(next);
                          if (isSelectedMediaLive) updateMediaOverlay({ loop: next });
                        }}
                      >
                        <Repeat className="h-3.5 w-3.5" />
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        disabled={!isSelectedMediaLive}
                        title={mediaOverlay?.muted ? "Activar audio" : "Silenciar"}
                        onClick={() => updateMediaOverlay({ muted: !mediaOverlay?.muted })}
                      >
                        {mediaOverlay?.muted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </RoundIconButton>
                    </div>
                    {isSelectedMediaLive && (
                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="text-[10px] text-muted-foreground w-12">Volumen</span>
                        <Slider
                          min={0}
                          max={100}
                          step={5}
                          value={[Math.round((mediaOverlay?.volume ?? 1) * 100)]}
                          onValueChange={([v]) =>
                            updateMediaOverlay({
                              volume: v / 100,
                              muted: v === 0,
                            })
                          }
                          className="flex-1"
                        />
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[10.5px] text-muted-foreground leading-relaxed">
                  Para ahorrar recursos, las miniaturas de video no se decodifican en segundo
                  plano y solo se reproduce un medio activo a la vez.
                </p>
              </div>

              <div className="p-3.5 space-y-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="w-full h-8 text-xs"
                  onClick={() => {
                    if (isSelectedMediaLive) {
                      clearMediaOverlay();
                      clearScreen();
                    } else {
                      void handleProjectMedia(selectedMedia, true);
                    }
                  }}
                >
                  {isSelectedMediaLive ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Quitar de pantalla
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" /> Proyectar al visor externo
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )
      ) : !hasActiveEditor ? (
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
              <div className="h-[56px] px-3.5 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-semibold truncate">Editar alerta</span>
                </div>
                {isDirty && (
                  <Badge variant="outline" className="text-[10px] shrink-0">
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
      </PageContainer>
    </div>
  );
};
