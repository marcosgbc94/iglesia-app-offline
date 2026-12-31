import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  EyeOff,
  Film,
  History,
  Image as ImageIcon,
  LocateFixed,
  MoreVertical,
  Palette,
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
import { useT } from "@/i18n";
import { openExternalProjectorIfClosed } from "@/lib/setlistPlayback";
import { useHeaderActionsCollapse } from "@/lib/useHeaderActionsCollapse";
import { applySlideLineFormatting } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { AlertsLiveToolsStrip } from "@/features/projector/VisorBottomStrip";
import {
  ProjectionStyleControls,
  RoundColorPicker,
  StyleTabActions,
} from "@/features/projector/ProjectionStyleControls";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import type { VisorTarget } from "@/lib/visorStyles";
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
import { Checkbox } from "@/components/ui/checkbox";
import { PageContainer } from "@/components/ui/page-container";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { EmptyState } from "@/components/ui/empty-state";
import { Slider } from "@/components/ui/slider";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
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
  const { t } = useT();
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
  const [selectionMode, setSelectionMode] = useState(false);
  const [checkedUuids, setCheckedUuids] = useState<Set<string>>(() => new Set());
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [isComposingNew, setIsComposingNew] = useState(false);
  const [rightPaneTab, setRightPaneTab] = useState<"editor" | "styles">("editor");
  const [styleTarget, setStyleTarget] = useState<VisorTarget>("internal");

  const [draftTitle, setDraftTitle] = useState("");
  const [draftText, setDraftText] = useState("");
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  // Ephemeral in-memory multimedia playback channel (never persisted to DB or disk)
  const [mediaItems, setMediaItems] = useState<EphemeralMediaItem[]>([]);
  const [mediaSelectionMode, setMediaSelectionMode] = useState(false);
  const [checkedMediaIds, setCheckedMediaIds] = useState<Set<string>>(() => new Set());
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const alertsHeaderRef = useRef<HTMLDivElement | null>(null);
  const alertsHeaderLeftRef = useRef<HTMLDivElement | null>(null);
  const alertsHeaderButtonCount =
    channelMode === "alerts" ? 2 : mediaItems.length > 0 ? 3 : 1;
  const alertsHeaderCollapsed = useHeaderActionsCollapse(
    alertsHeaderRef,
    alertsHeaderLeftRef,
    {
      buttonCount: alertsHeaderButtonCount,
      buttonGap: 4,
      deps: [channelMode, alerts.length, mediaItems.length, activeTab],
    }
  );
  const [mediaFit, setMediaFit] = useState<"contain" | "cover">("contain");
  const [mediaBgColor, setMediaBgColor] = useState("#000000");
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
          const fileName =
            pdfPath.replace(/\\/g, "/").split("/").pop() ||
            t("mediaChannel.presentationFilenameFallback");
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
              t("mediaChannel.pdfPartialTitle"),
              t("mediaChannel.pdfPartialDesc", {
                loaded: pdfSlides.length,
                total: totalPages,
                name: fileName,
              })
            );
          }
        }
        if (firstPdfSlideId && added.length === 0) {
          setSelectedMediaId((prev) => prev ?? firstPdfSlideId);
        }
        if (totalPdfSlides > 0) {
          notifySuccess(
            t("mediaChannel.pdfReadyTitle"),
            totalPdfSlides === 1
              ? t("mediaChannel.pdfReadyOne")
              : t("mediaChannel.pdfReadyMany", { count: totalPdfSlides })
          );
        }
      } catch (err) {
        showErrorDialog(t("mediaChannel.pdfReadError"), err);
      } finally {
        setLoadingPdf(false);
      }
    } else if (added.length > 0) {
      notifySuccess(
        t("mediaChannel.mediaLoadedTitle"),
        added.length === 1
          ? t("mediaChannel.mediaLoadedOne", { name: added[0].name })
          : t("mediaChannel.mediaLoadedMany", { count: added.length })
      );
    }
  };

  const handlePickMediaFiles = async () => {
    try {
      const selected = await openFileDialog({
        multiple: true,
        title: t("mediaChannel.pickFilesTitle"),
        filters: [
          {
            name: t("mediaChannel.filterAll"),
            extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS, ...PDF_EXTENSIONS],
          },
          { name: t("mediaChannel.filterPdf"), extensions: [...PDF_EXTENSIONS] },
          { name: t("mediaChannel.filterImages"), extensions: [...IMAGE_EXTENSIONS] },
          { name: t("mediaChannel.filterVideos"), extensions: [...VIDEO_EXTENSIONS] },
        ],
      });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      await appendMediaPaths(paths);
    } catch (err) {
      showErrorDialog(t("mediaChannel.pickFilesError"), err);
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
        showErrorDialog(t("mediaChannel.pdfReadError"), err);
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
          section:
            item.kind === "video"
              ? t("mediaChannel.kindVideo")
              : t("mediaChannel.kindImage"),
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
      backgroundColor: mediaBgColor,
    });
  };

  const handleRemoveMediaItem = (itemId: string) => {
    const target = mediaItems.find((m) => m.id === itemId);
    if (target) revokeMediaItem(target);
    if (mediaOverlay?.songUuid === `channel:${itemId}`) {
      clearScreen();
    }
    setCheckedMediaIds((prev) => {
      if (!prev.has(itemId)) return prev;
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
    setMediaItems((prev) => {
      const next = prev.filter((m) => m.id !== itemId);
      if (selectedMediaId === itemId) {
        setSelectedMediaId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleRemoveSelectedMedia = () => {
    if (checkedMediaIds.size === 0) return;
    const removedSet = new Set(checkedMediaIds);
    const removedCount = mediaItems.filter((m) => removedSet.has(m.id)).length;
    if (removedCount === 0) {
      setCheckedMediaIds(new Set());
      return;
    }
    for (const item of mediaItems) {
      if (removedSet.has(item.id)) {
        revokeMediaItem(item);
        if (mediaOverlay?.songUuid === `channel:${item.id}`) {
          clearScreen();
        }
      }
    }
    setMediaItems((prev) => {
      const next = prev.filter((m) => !removedSet.has(m.id));
      if (selectedMediaId && removedSet.has(selectedMediaId)) {
        setSelectedMediaId(next[0]?.id ?? null);
      }
      return next;
    });
    setCheckedMediaIds(new Set());
    notifySuccess(
      t("mediaChannel.bulkRemovedTitle"),
      removedCount === 1
        ? t("mediaChannel.bulkRemovedOne")
        : t("mediaChannel.bulkRemovedMany", { count: removedCount })
    );
  };

  const handleClearAllMedia = () => {
    for (const item of mediaItems) {
      revokeMediaItem(item);
    }
    if (mediaOverlay?.songUuid.startsWith("channel:")) {
      clearScreen();
    }
    setMediaItems([]);
    setCheckedMediaIds(new Set());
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
        section:
          selectedMedia.kind === "video"
            ? t("mediaChannel.kindVideo")
            : t("mediaChannel.kindImage"),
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
        backgroundColor: mediaBgColor,
      },
    };
  }, [
    selectedMedia,
    isSelectedMediaLive,
    livePayload,
    mediaFit,
    mediaBgColor,
    mediaLoop,
    mediaZoom,
    mediaPanX,
    mediaPanY,
  ]);

  const [showTrash, setShowTrash] = useState(false);

  const loadAlerts = async (trash = showTrash) => {
    try {
      const list = await api.listAlerts(trash);
      setAlerts(list);
    } catch (err) {
      showErrorDialog(t("alertsExtra.loadError"), err);
    }
  };

  useEffect(() => {
    void loadAlerts(showTrash);
  }, [showTrash]);

  const handleRestoreAlert = async (alert: Alert) => {
    try {
      await api.restoreAlert(alert.uuid);
      notifySuccess(t("alertsExtra.restoredTitle"), alert.title);
      await loadAlerts(showTrash);
    } catch (err) {
      showErrorDialog(t("alertsExtra.restoreError"), err);
    }
  };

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

  useEffect(() => {
    const onCloseMatching = (e: Event) => {
      const uuids = (e as CustomEvent<string[]>).detail;
      if (!Array.isArray(uuids) || uuids.length === 0) return;
      setSelectedUuid((prev) => (prev && uuids.includes(prev) ? null : prev));
    };
    window.addEventListener("himnario:close-alerts-if-matching", onCloseMatching);
    return () => window.removeEventListener("himnario:close-alerts-if-matching", onCloseMatching);
  }, []);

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
      setBreadcrumbSubLabel({ tab: "alerts", label: t("alerts.newAlert") });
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
  const alertsListRef = useRef<HTMLDivElement | null>(null);
  const { pageSize: alertPageSize } = useAutoPageSize(alertsListRef, {
    rowHeight: 68,
    paddingY: 12,
    minRows: 5,
    fallback: 12,
    reattachKey: `${activeTab}:${channelMode}`,
  });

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
    const cleanTitle = title.trim() || t("alertsExtra.alertFallbackTitle");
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
        songTitle: draftTitle.trim() || t("alertsExtra.alertFallbackTitle"),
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
      songTitle: draftTitle.trim() || t("alertsExtra.alertFallbackTitle"),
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
    const alertLabel = draftTitle.trim() || t("alerts.newAlert");
    const ok = await confirmAction({
      title: t("alertsExtra.closeAlertTitle"),
      description: isThisAlertLive
        ? t("alertsExtra.closeAlertDescLive", { title: alertLabel })
        : t("alertsExtra.closeAlertDesc", { title: alertLabel }),
      confirmLabel: t("alertsExtra.closeAlertConfirm"),
      cancelLabel: t("alertsExtra.keepEditing"),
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
      showErrorDialog(t("alertsExtra.emptyAlertTitle"), t("alertsExtra.emptyAlertDesc"));
      return;
    }
    projectSlides("alert", slides, 0, {
      songTitle: targetTitle.trim() || t("alertsExtra.alertFallbackTitle"),
      songTone: null,
    });
    void api.recordUserActivity(
      "alert",
      targetId || "alert",
      targetTitle.trim() || t("alertsExtra.alertFallbackTitle")
    );

    await openExternalProjectorIfClosed();
  };

  const handleSaveAlert = async (saveAsNew = false) => {
    const cleanTitle = draftTitle.trim();
    const cleanText = draftText.trim();
    if (!cleanTitle || !cleanText) {
      showErrorDialog(t("alertsExtra.incompleteTitle"), t("alertsExtra.incompleteDesc"));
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
        saveAsNew || !selectedUuid
          ? t("alertsExtra.savedTitle")
          : t("alertsExtra.updatedTitle"),
        t("alertsExtra.savedDesc", { title: saved.title })
      );
    } catch (err) {
      showErrorDialog(t("alertsExtra.saveError"), err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAlert = async (alert: Alert) => {
    const ok = await confirmAction({
      title: t("alertsExtra.deleteTitle", { title: alert.title }),
      description: t("alertsExtra.deleteDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteAlert(alert.uuid);
      setAlerts((prev) => prev.filter((a) => a.uuid !== alert.uuid));
      setCheckedUuids((prev) => {
        if (!prev.has(alert.uuid)) return prev;
        const next = new Set(prev);
        next.delete(alert.uuid);
        return next;
      });
      if (selectedUuid === alert.uuid) {
        handleCloseEditor();
      }
      notifySuccess(
        t("alertsExtra.deletedTitle"),
        t("alertsExtra.deletedDesc", { title: alert.title })
      );
    } catch (err) {
      showErrorDialog(t("alertsExtra.deleteError"), err);
    }
  };

  const handleDuplicateAlert = (alert: Alert) => {
    setSelectedUuid(null);
    setIsComposingNew(true);
    setDraftTitle(`${alert.title} (${t("alertsExtra.copySuffix")})`);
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
        <CardHeader ref={alertsHeaderRef} className="h-[56px] py-0">
          <div ref={alertsHeaderLeftRef} className="flex items-center gap-2 min-w-0">
            {channelMode === "alerts" ? (
              <Bell className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <Film className="h-4 w-4 text-primary shrink-0" />
            )}
            <CardTitle className="truncate">
              {channelMode === "alerts"
                ? t("alertsExtra.alertsHeading")
                : t("mediaChannel.heading")}
            </CardTitle>
            <Badge variant="secondary" className="text-[10px] shrink-0 tabular-nums">
              {channelMode === "alerts" ? alerts.length : mediaItems.length}
            </Badge>
          </div>
          {alertsHeaderCollapsed ? (
            <div className="flex items-center shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <RoundIconButton
                    size="sm"
                    active={channelMode === "alerts" ? selectionMode : mediaSelectionMode}
                    tone="primary"
                    title={t("alertsExtra.moreOptions")}
                    aria-label={t("alertsExtra.moreOptions")}
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {channelMode === "alerts" ? (
                    <>
                      <DropdownMenuItem onSelect={handleNewAlert}>
                        <Plus className="h-4 w-4 text-primary" />
                        <span>{t("alerts.newAlert")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          setSelectionMode((prev) => {
                            if (prev) setCheckedUuids(new Set());
                            return !prev;
                          });
                        }}
                      >
                        <CheckSquare className="h-4 w-4 text-muted-foreground" />
                        <span>
                          {selectionMode
                            ? t("alertsExtra.exitSelection")
                            : t("alertsExtra.selectAlerts")}
                        </span>
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <>
                      <DropdownMenuItem onSelect={() => void handlePickMediaFiles()}>
                        <Plus className="h-4 w-4 text-primary" />
                        <span>{t("mediaChannel.addMediaTooltip")}</span>
                      </DropdownMenuItem>
                      {mediaItems.length > 0 && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => {
                              setMediaSelectionMode((prev) => {
                                if (prev) setCheckedMediaIds(new Set());
                                return !prev;
                              });
                            }}
                          >
                            <CheckSquare className="h-4 w-4 text-muted-foreground" />
                            <span>
                              {mediaSelectionMode
                                ? t("mediaChannel.exitSelection")
                                : t("mediaChannel.selectMedia")}
                            </span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onSelect={handleClearAllMedia}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>{t("mediaChannel.clearGallery")}</span>
                          </DropdownMenuItem>
                        </>
                      )}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              {channelMode === "alerts" && (
                <RoundIconButton
                  size="sm"
                  active={showTrash}
                  tone={showTrash ? "amber" : "default"}
                  onClick={() => {
                    setShowTrash((prev) => !prev);
                    setSelectionMode(false);
                    setCheckedUuids(new Set());
                    setSelectedUuid(null);
                  }}
                  title={
                    showTrash
                      ? t("churchAdmin.viewActiveTooltip")
                      : t("churchAdmin.viewTrashTooltip")
                  }
                  aria-label={
                    showTrash
                      ? t("churchAdmin.viewActiveTooltip")
                      : t("churchAdmin.viewTrashTooltip")
                  }
                >
                  <History className="h-3.5 w-3.5" />
                </RoundIconButton>
              )}
              {channelMode === "alerts" && !showTrash && (
                <RoundIconButton
                  size="sm"
                  active={selectionMode}
                  tone="primary"
                  onClick={() => {
                    setSelectionMode((prev) => {
                      if (prev) setCheckedUuids(new Set());
                      return !prev;
                    });
                  }}
                  title={
                    selectionMode ? t("alertsExtra.exitSelection") : t("alertsExtra.selectAlerts")
                  }
                  aria-label={
                    selectionMode ? t("alertsExtra.exitSelection") : t("alertsExtra.selectAlerts")
                  }
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                </RoundIconButton>
              )}
              {channelMode === "media" && mediaItems.length > 0 && (
                <>
                  <RoundIconButton
                    size="sm"
                    active={mediaSelectionMode}
                    tone="primary"
                    onClick={() => {
                      setMediaSelectionMode((prev) => {
                        if (prev) setCheckedMediaIds(new Set());
                        return !prev;
                      });
                    }}
                    title={
                      mediaSelectionMode
                        ? t("mediaChannel.exitSelection")
                        : t("mediaChannel.selectMedia")
                    }
                    aria-label={
                      mediaSelectionMode
                        ? t("mediaChannel.exitSelection")
                        : t("mediaChannel.selectMedia")
                    }
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </RoundIconButton>
                  <RoundIconButton
                    size="sm"
                    tone="destructive"
                    className="text-muted-foreground hover:text-destructive hover:bg-destructive/15"
                    title={t("mediaChannel.clearGallery")}
                    aria-label={t("mediaChannel.clearGallery")}
                    onClick={handleClearAllMedia}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </>
              )}
              <RoundIconButton
                size="sm"
                active
                tone="primary"
                title={
                  channelMode === "alerts"
                    ? t("alerts.newAlert")
                    : t("mediaChannel.addMediaTooltip")
                }
                aria-label={
                  channelMode === "alerts"
                    ? t("alerts.newAlert")
                    : t("mediaChannel.addMediaTooltip")
                }
                onClick={() => {
                  if (channelMode === "alerts") handleNewAlert();
                  else void handlePickMediaFiles();
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </RoundIconButton>
            </div>
          )}
        </CardHeader>

        {/* Channel Mode Switcher: Alertas | Multimedia (underline tabs) */}
        <SidePaneTabBar
          fullWidth
          className="h-9 px-3 border-b border-border/60 mb-2"
          tabs={[
            {
              id: "alerts",
              label: t("alerts.alertsTab"),
              icon: <Bell className="h-3.5 w-3.5 shrink-0" />,
            },
            {
              id: "media",
              label: t("mediaChannel.heading"),
              icon: <Film className="h-3.5 w-3.5 shrink-0" />,
              badge: mediaItems.length > 0 ? mediaItems.length : null,
            },
          ]}
          activeTab={channelMode}
          onTabChange={setChannelMode}
        />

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
            placeholder={t("alertsExtra.searchPlaceholder")}
            className="h-8 text-xs"
          />
        </div>

        <div ref={alertsListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {filteredAlerts.length === 0 ? (
            <div className="h-full flex items-center justify-center p-3">
              <EmptyState
                compact
                icon={searchQuery.trim() ? <Search className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                title={
                  searchQuery.trim()
                    ? t("alertsExtra.noResultsTitle")
                    : t("alertsExtra.emptyListTitle")
                }
                description={
                  searchQuery.trim()
                    ? t("alertsExtra.noResultsDesc", { query: searchQuery.trim() })
                    : t("alertsExtra.emptyListDesc")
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
                      {t("alertsExtra.clearSearch")}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outlinePrimary"
                      className="h-7 text-[11px]"
                      onClick={handleNewAlert}
                    >
                      <Plus className="h-3.5 w-3.5" /> {t("alerts.newAlert")}
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            paginatedAlerts.map((alert) => {
              const active = !isComposingNew && selectedUuid === alert.uuid;
              const isChecked = checkedUuids.has(alert.uuid);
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
                          label: t("alertsExtra.openAlert"),
                          icon: <Bell />,
                          onSelect: () => handleSelectAlert(alert),
                        },
                        {
                          label: t("alertsExtra.projectNow"),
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
                          label: t("alertsExtra.duplicateAlert"),
                          icon: <CopyPlus />,
                          onSelect: () => handleDuplicateAlert(alert),
                        },
                        {
                          label: t("alertsExtra.copyText"),
                          icon: <Copy />,
                          onSelect: async () => {
                            try {
                              await navigator.clipboard.writeText(`${alert.title}\n${alert.text}`);
                              notifySuccess(
                                t("alertsExtra.copiedTitle"),
                                t("alertsExtra.copiedDesc", { title: alert.title })
                              );
                            } catch {
                              // ignore
                            }
                          },
                        },
                        { type: "separator" },
                        {
                          label: t("alertsExtra.deleteAlertAction"),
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
                  {selectionMode && (
                    <div
                      className="pt-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isChecked}
                        aria-label={t("alertsExtra.selectAlertAria", { title: alert.title })}
                        onCheckedChange={(checked) => {
                          setCheckedUuids((prev) => {
                            const next = new Set(prev);
                            if (checked === true) {
                              next.add(alert.uuid);
                            } else {
                              next.delete(alert.uuid);
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">{alert.title}</span>
                      {isLive && (
                        <Badge className="text-[9px] px-1.5 py-0 bg-emerald-500 text-white shrink-0">
                          {t("alertsExtra.badgeLive")}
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
                      title={t("alertsExtra.projectNowTooltip")}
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
                          title={t("alertsExtra.moreOptions")}
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {showTrash ? (
                          <DropdownMenuItem onSelect={() => void handleRestoreAlert(alert)}>
                            <RotateCcw className="h-3.5 w-3.5 text-primary" />
                            <span>{t("churchAdmin.restoreBtn")}</span>
                          </DropdownMenuItem>
                        ) : (
                          <>
                            <DropdownMenuItem onSelect={() => handleSelectAlert(alert)}>
                              <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{t("alertsExtra.openAlert")}</span>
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
                              <span>{t("alertsExtra.projectNow")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleDuplicateAlert(alert)}>
                              <CopyPlus className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{t("alertsExtra.duplicateAlert")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={async () => {
                                try {
                                  await navigator.clipboard.writeText(`${alert.title}\n${alert.text}`);
                                  notifySuccess(
                                    t("alertsExtra.copiedTitle"),
                                    t("alertsExtra.copiedDesc", { title: alert.title })
                                  );
                                } catch {
                                  // ignore
                                }
                              }}
                            >
                              <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{t("alertsExtra.copyText")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive focus:bg-destructive/10"
                              onSelect={() => void handleDeleteAlert(alert)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>{t("alertsExtra.deleteAlertAction")}</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Contextual Bulk Action Bar when alerts are checked */}
        {checkedUuids.size > 0 && (
          <div className="px-3 py-2 border-t border-primary/20 bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
            <span className="font-semibold text-primary tabular-nums truncate min-w-0">
              {checkedUuids.size === 1
                ? t("alertsExtra.bulkSelectedOne")
                : t("alertsExtra.bulkSelectedMany", { count: checkedUuids.size })}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <RoundIconButton
                size="sm"
                title={t("alertsExtra.bulkCopyTooltip")}
                aria-label={t("alertsExtra.bulkCopyTooltip")}
                onClick={async () => {
                  const selectedList = alerts.filter((a) => checkedUuids.has(a.uuid));
                  if (selectedList.length === 0) return;
                  try {
                    const combined = selectedList.map((a) => `${a.title}\n${a.text}`).join("\n\n");
                    await navigator.clipboard.writeText(combined);
                    notifySuccess(
                      t("alertsExtra.copiedTitle"),
                      selectedList.length === 1
                        ? t("alertsExtra.bulkCopiedOne")
                        : t("alertsExtra.bulkCopiedMany", { count: selectedList.length })
                    );
                  } catch {
                    // ignore
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </RoundIconButton>

              <RoundIconButton
                size="sm"
                active
                tone="destructive"
                title={t("common.delete")}
                aria-label={t("common.delete")}
                onClick={async () => {
                  const count = checkedUuids.size;
                  const ok = await confirmAction({
                    title:
                      count === 1
                        ? t("alertsExtra.bulkDeleteTitleOne")
                        : t("alertsExtra.bulkDeleteTitleMany", { count }),
                    description: t("alertsExtra.bulkDeleteDesc"),
                    confirmLabel: t("common.delete"),
                    variant: "destructive",
                  });
                  if (!ok) return;
                  const uuidsToDelete = Array.from(checkedUuids);
                  const deletedUuids: string[] = [];
                  try {
                    for (const uuid of uuidsToDelete) {
                      await api.deleteAlert(uuid);
                      deletedUuids.push(uuid);
                    }
                    const deletedSet = new Set(deletedUuids);
                    setAlerts((prev) => prev.filter((a) => !deletedSet.has(a.uuid)));
                    if (selectedUuid && deletedSet.has(selectedUuid)) {
                      handleCloseEditor();
                    }
                    setCheckedUuids(new Set());
                    notifySuccess(
                      t("alertsExtra.bulkDeleteSuccessTitle"),
                      t("alertsExtra.bulkDeleteSuccessDesc", { count: deletedUuids.length })
                    );
                  } catch (err) {
                    if (deletedUuids.length > 0) {
                      const deletedSet = new Set(deletedUuids);
                      setAlerts((prev) => prev.filter((a) => !deletedSet.has(a.uuid)));
                      if (selectedUuid && deletedSet.has(selectedUuid)) {
                        handleCloseEditor();
                      }
                      setCheckedUuids((prev) => {
                        const next = new Set(prev);
                        for (const u of deletedUuids) next.delete(u);
                        return next;
                      });
                    }
                    showErrorDialog(t("alertsExtra.bulkDeleteError"), err);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </RoundIconButton>

              <RoundIconButton
                size="sm"
                title={t("alertsExtra.clearSelection")}
                aria-label={t("alertsExtra.clearSelection")}
                onClick={() => setCheckedUuids(new Set())}
              >
                <X className="h-3.5 w-3.5" />
              </RoundIconButton>
            </div>
          </div>
        )}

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
                      ? t("mediaChannel.processingPdf")
                      : t("mediaChannel.dropOrSelect")}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {t("mediaChannel.ephemeralHint")}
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
                    title={t("mediaChannel.emptyGalleryTitle")}
                    description={t("mediaChannel.emptyGalleryDesc")}
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-[11px]"
                        onClick={() => void handlePickMediaFiles()}
                      >
                        <Plus className="h-3.5 w-3.5" /> {t("mediaChannel.addFilesBtn")}
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {mediaItems.map((item) => {
                    const isSelected = selectedMediaId === item.id;
                    const isChecked = checkedMediaIds.has(item.id);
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

                          {mediaSelectionMode && (
                            <div
                              className="absolute top-1.5 left-1.5 z-10 rounded-md bg-black/55 p-0.5 backdrop-blur-xs"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Checkbox
                                checked={isChecked}
                                aria-label={t("mediaChannel.selectMediaAria", { name: item.name })}
                                onCheckedChange={(checked) => {
                                  setCheckedMediaIds((prev) => {
                                    const next = new Set(prev);
                                    if (checked === true) {
                                      next.add(item.id);
                                    } else {
                                      next.delete(item.id);
                                    }
                                    return next;
                                  });
                                }}
                              />
                            </div>
                          )}

                          {isLive && (
                            <span
                              className={`absolute left-1.5 rounded-full bg-emerald-500 text-white px-1.5 py-0.5 text-[9px] font-bold shadow ${
                                mediaSelectionMode ? "bottom-1.5" : "top-1.5"
                              }`}
                            >
                              {t("alertsExtra.badgeLive")}
                            </span>
                          )}

                          <button
                            type="button"
                            title={t("mediaChannel.removeFromGallery")}
                            aria-label={t("mediaChannel.removeMediaAria", { name: item.name })}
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

            {/* Contextual Bulk Action Bar when media items are checked */}
            {checkedMediaIds.size > 0 && (
              <div className="px-3 py-2 border-t border-primary/20 bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
                <span className="font-semibold text-primary tabular-nums truncate min-w-0">
                  {checkedMediaIds.size === 1
                    ? t("mediaChannel.bulkSelectedOne")
                    : t("mediaChannel.bulkSelectedMany", { count: checkedMediaIds.size })}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <RoundIconButton
                    size="sm"
                    active
                    tone="destructive"
                    title={t("mediaChannel.bulkRemoveTooltip")}
                    aria-label={t("mediaChannel.bulkRemoveTooltip")}
                    onClick={handleRemoveSelectedMedia}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </RoundIconButton>
                  <RoundIconButton
                    size="sm"
                    title={t("mediaChannel.clearSelection")}
                    aria-label={t("mediaChannel.clearSelection")}
                    onClick={() => setCheckedMediaIds(new Set())}
                  >
                    <X className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* CENTER/RIGHT UNIFIED ISLAND: Alerts Editor OR Multimedia Player */}
      {channelMode === "media" ? (
        !selectedMedia ? (
          <div className="h-full min-h-0 flex items-center justify-center">
            <EmptyState
              icon={<Film className="h-7 w-7" />}
              title={t("mediaChannel.readyTitle")}
              description={t("mediaChannel.readyDesc")}
              action={
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={() => void handlePickMediaFiles()}
                >
                  <Upload className="h-4 w-4" /> {t("mediaChannel.selectFilesBtn")}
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
                      {selectedMedia.kind === "video"
                        ? t("mediaChannel.tempVideo")
                        : t("mediaChannel.tempImage")}{" "}
                      · {selectedMedia.extension}
                    </div>
                  </div>
                  <Badge
                    variant={isSelectedMediaLive ? "default" : "secondary"}
                    className={`shrink-0 text-[10px] ${
                      isSelectedMediaLive ? "bg-emerald-600 text-white" : ""
                    }`}
                  >
                    {isSelectedMediaLive
                      ? t("alertsExtra.badgeLive")
                      : t("alertsExtra.badgePreview")}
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
                      <EyeOff className="h-3.5 w-3.5" /> {t("mediaChannel.removeFromScreenShort")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title={t("mediaChannel.closePreview")}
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

              <div className="flex-1 min-h-0 flex flex-col pb-2.5 text-xs">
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
                  <span className="text-xs font-semibold truncate">
                    {t("mediaChannel.controlsTitle")}
                  </span>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {selectedMediaIndex + 1}/{mediaItems.length}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-4 space-y-4">
                {/* Gallery Prev/Next */}
                {mediaItems.length > 1 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t("mediaChannel.galleryNav")}</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={selectedMediaIndex <= 0}
                        onClick={() => handleStepMedia(-1)}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" /> {t("mediaChannel.prev")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={selectedMediaIndex >= mediaItems.length - 1}
                        onClick={() => handleStepMedia(1)}
                      >
                        {t("mediaChannel.next")} <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Fit mode */}
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("mediaChannel.screenFit")}</Label>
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
                      {t("mediaChannel.fitContain")}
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
                      {t("mediaChannel.fitCover")}
                    </button>
                  </div>
                </div>

                {/* Background color for transparent PNG / contained images */}
                {selectedMedia.kind === "image" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">{t("mediaChannel.backgroundColor")}</Label>
                      <span className="text-[10px] font-mono uppercase text-muted-foreground">
                        {mediaBgColor}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border bg-background/70 px-2.5 py-1.5">
                      <RoundColorPicker
                        value={mediaBgColor}
                        onChange={(val) => {
                          setMediaBgColor(val);
                          if (isSelectedMediaLive) updateMediaOverlay({ backgroundColor: val });
                        }}
                        title={t("mediaChannel.backgroundColor")}
                      />
                      <div className="flex items-center gap-1.5 flex-1">
                        {["#000000", "#ffffff", "#0f172a", "#1e293b", "#f8fafc"].map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            aria-label={swatch}
                            title={swatch}
                            onClick={() => {
                              setMediaBgColor(swatch);
                              if (isSelectedMediaLive) {
                                updateMediaOverlay({ backgroundColor: swatch });
                              }
                            }}
                            className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                              mediaBgColor.toLowerCase() === swatch
                                ? "ring-2 ring-primary ring-offset-1 ring-offset-background border-primary"
                                : "border-black/25 dark:border-white/25"
                            }`}
                            style={{ backgroundColor: swatch }}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-snug">
                      {t("mediaChannel.backgroundColorHint")}
                    </p>
                  </div>
                )}

                {/* Zoom & Pan controls (100% – 300%) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs">{t("mediaChannel.zoom")}</Label>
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
                      title={t("mediaChannel.zoomOut")}
                      aria-label={t("mediaChannel.zoomOut")}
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
                      title={t("mediaChannel.zoomIn")}
                      aria-label={t("mediaChannel.zoomIn")}
                      onClick={() => applyZoom(mediaZoom + 0.15)}
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </div>

                  {/* Directional Pan D-Pad when zoomed in */}
                  {mediaZoom > 1.001 && (
                    <div className="rounded-xl border border-border/70 bg-background/50 p-2.5 flex items-center justify-between gap-3">
                      <div className="text-[10.5px] text-muted-foreground leading-snug">
                        <div className="font-semibold text-foreground">
                          {t("mediaChannel.panTitle")}
                        </div>
                        <div>{t("mediaChannel.panDesc")}</div>
                      </div>
                      <div className="grid grid-cols-3 gap-1 shrink-0">
                        <div />
                        <RoundIconButton
                          size="sm"
                          title={t("mediaChannel.panUp")}
                          aria-label={t("mediaChannel.panUp")}
                          onClick={() => nudgePan(0, 8)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <div />
                        <RoundIconButton
                          size="sm"
                          title={t("mediaChannel.panLeft")}
                          aria-label={t("mediaChannel.panLeft")}
                          onClick={() => nudgePan(8, 0)}
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <RoundIconButton
                          size="sm"
                          active={mediaPanX !== 0 || mediaPanY !== 0}
                          tone="primary"
                          title={t("mediaChannel.panCenter")}
                          aria-label={t("mediaChannel.panCenter")}
                          onClick={resetPan}
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <RoundIconButton
                          size="sm"
                          title={t("mediaChannel.panRight")}
                          aria-label={t("mediaChannel.panRight")}
                          onClick={() => nudgePan(-8, 0)}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </RoundIconButton>
                        <div />
                        <RoundIconButton
                          size="sm"
                          title={t("mediaChannel.panDown")}
                          aria-label={t("mediaChannel.panDown")}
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
                    <div className="text-[11px] font-semibold">
                      {t("mediaChannel.videoPlayback")}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <RoundIconButton
                        size="sm"
                        active={Boolean(isSelectedMediaLive && mediaOverlay?.playing)}
                        tone="primary"
                        title={
                          isSelectedMediaLive && mediaOverlay?.playing
                            ? t("mediaChannel.pauseVideo")
                            : t("mediaChannel.playVideo")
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
                        title={t("mediaChannel.restartFromZero")}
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
                        title={
                          mediaLoop ? t("mediaChannel.disableLoop") : t("mediaChannel.enableLoop")
                        }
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
                        title={
                          mediaOverlay?.muted ? t("mediaChannel.unmute") : t("mediaChannel.mute")
                        }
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
                        <span className="text-[10px] text-muted-foreground w-12">
                          {t("mediaChannel.volume")}
                        </span>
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
                  {t("mediaChannel.resourceHint")}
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
                      <EyeOff className="h-3.5 w-3.5" /> {t("alertsExtra.removeFromScreen")}
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" /> {t("alertsExtra.projectToExternal")}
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
            title={t("alertsExtra.noActiveAlertTitle")}
            description={t("alertsExtra.noActiveAlertDesc")}
            action={
              <Button size="sm" variant="outlinePrimary" onClick={handleNewAlert}>
                <Plus className="h-4 w-4" /> {t("alerts.newAlert")}
              </Button>
            }
          />
        </div>
      ) : (
        <Card className="h-full min-h-0 min-w-0 flex flex-col overflow-hidden">
          <CardHeader className="relative z-10 h-[56px] py-0 px-4 flex items-center justify-between gap-3 shrink-0">
            {/* Left: Alert Title, Subtitle & Status Badges */}
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <CardTitle className="truncate">
                  {draftTitle.trim() || t("alerts.newAlert")}
                </CardTitle>
                <div className="text-[10.5px] text-muted-foreground truncate">
                  {t("alertsExtra.projectionSubtitle")}
                </div>
              </div>
              <Badge
                variant={isThisAlertLive ? "default" : "secondary"}
                className={`shrink-0 text-[10px] ${
                  isThisAlertLive ? "bg-emerald-600 text-white" : ""
                }`}
              >
                {isThisAlertLive ? t("alertsExtra.badgeLive") : t("alertsExtra.badgePreview")}
              </Badge>
              {isDirty && (
                <Badge variant="outline" className="text-[10px] shrink-0 hidden sm:inline-flex">
                  {t("alertsExtra.unsavedBadge")}
                </Badge>
              )}
            </div>

            {/* Far Right: Close X */}
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                title={t("alertsExtra.closeAlertConfirm")}
                onClick={() => void requestCloseEditor()}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          {/* 2-Column Split Body: Left Local Visor + Right Editor/Styles Tabs */}
          <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)]">
            {/* LEFT/CENTER: Clean Local Visor + Live Tools Quick Strip */}
            <div className="min-w-0 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden text-xs">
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
                      songTitle: draftTitle.trim() || t("alertsExtra.alertFallbackTitle"),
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

              <AlertsLiveToolsStrip />
            </div>

          {/* RIGHT: Floating flat rounded container with Alert Editor | Styles tabs */}
          <div className="relative z-10 min-h-0 m-2.5 ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane">
              <SidePaneTabBar
                tabs={[
                  {
                    id: "editor",
                    label: t("alertsExtra.editAlertTitle"),
                    icon: <Bell className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: "styles",
                    label: t("nav.styles"),
                    icon: <Palette className="h-3.5 w-3.5 shrink-0" />,
                  },
                ]}
                activeTab={rightPaneTab}
                onTabChange={setRightPaneTab}
                actions={
                  rightPaneTab === "styles" ? (
                    <StyleTabActions context="alerts" target={styleTarget} />
                  ) : null
                }
              />
              {rightPaneTab === "styles" ? (
                <ProjectionStyleControls
                  context="alerts"
                  target={styleTarget}
                  onTargetChange={setStyleTarget}
                />
              ) : (
              <>
              <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-4 space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="alert-title" className="text-xs">
                    {t("alertsExtra.fieldTitle")}
                  </Label>
                  <Input
                    id="alert-title"
                    leftIcon={<Bell />}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder={t("alertsExtra.fieldTitlePlaceholder")}
                  />
                </div>

                <div className="space-y-1.5 flex-1 flex flex-col">
                  <Label htmlFor="alert-text" className="text-xs">
                    {t("alertsExtra.fieldText")}
                  </Label>
                  <Textarea
                    id="alert-text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={t("alertsExtra.fieldTextPlaceholder")}
                    className="min-h-[120px] text-xs leading-relaxed resize-y"
                  />
                  <p className="text-[10.5px] text-muted-foreground">
                    {t("alertsExtra.livePreviewHint")}
                  </p>
                </div>
              </div>

              <div className="p-3.5 space-y-2 shrink-0">
                {(() => {
                  const isProjectingExternal = projectorOpen && isThisAlertLive;
                  return (
                    <Button
                      type="button"
                      size="sm"
                      variant={isProjectingExternal ? "outline" : "default"}
                      className={`w-full h-8 text-xs ${
                        isProjectingExternal
                          ? "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          : ""
                      }`}
                      disabled={!isProjectingExternal && draftSlides.length === 0}
                      onClick={() => {
                        if (isProjectingExternal) {
                          clearScreen();
                        } else {
                          void handleProjectNow();
                        }
                      }}
                    >
                      {isProjectingExternal ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> {t("common.stopProjecting")}
                        </>
                      ) : (
                        <>
                          <Send className="h-3.5 w-3.5" /> {t("common.project")}
                        </>
                      )}
                    </Button>
                  );
                })()}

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
                      ? t("common.saving")
                      : selectedUuid
                        ? t("alertsExtra.saveChanges")
                        : t("alertsExtra.saveAlert")}
                  </Button>

                  {selectedUuid && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs shrink-0"
                      title={t("alertsExtra.saveAsNewTooltip")}
                      disabled={saving || !draftTitle.trim() || !draftText.trim()}
                      onClick={() => void handleSaveAlert(true)}
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              </>
              )}
          </div>
          </div>
        </Card>
      )}
      </div>
      </PageContainer>
    </div>
  );
};
