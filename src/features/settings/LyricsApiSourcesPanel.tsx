import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  SquarePen,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  LyricsApiProviderType,
  LyricsApiSource,
  LyricsApiTestResult,
} from "@/types/models";

interface LyricsApiSourcesPanelProps {
  webSearchEnabled: boolean;
  onToggleWebSearchEnabled: (enabled: boolean) => Promise<void>;
}

const PROVIDER_TYPES: LyricsApiProviderType[] = ["lrclib", "lyrics_ovh", "json_generico"];

const PROVIDER_PRESET_BASE: Record<
  LyricsApiProviderType,
  { baseUrl: string; searchPath: string; supportsTimings: boolean }
> = {
  lrclib: {
    baseUrl: "https://lrclib.net",
    searchPath: "/api/search",
    supportsTimings: true,
  },
  lyrics_ovh: {
    baseUrl: "https://api.lyrics.ovh",
    searchPath: "/v1",
    supportsTimings: false,
  },
  json_generico: {
    baseUrl: "https://",
    searchPath: "/api/search",
    supportsTimings: false,
  },
};

export const LyricsApiSourcesPanel: React.FC<LyricsApiSourcesPanelProps> = ({
  webSearchEnabled,
  onToggleWebSearchEnabled,
}) => {
  const { t } = useT();
  const isOnline = useOnlineStatus();
  const [sources, setSources] = useState<LyricsApiSource[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [loading, setLoading] = useState(true);
  const [togglingGlobal, setTogglingGlobal] = useState(false);
  const [testingUuid, setTestingUuid] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, LyricsApiTestResult>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<LyricsApiSource | null>(null);
  const [name, setName] = useState("");
  const [providerType, setProviderType] = useState<LyricsApiProviderType>("lrclib");
  const [baseUrl, setBaseUrl] = useState("");
  const [searchPath, setSearchPath] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [clearApiKey, setClearApiKey] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [authHeader, setAuthHeader] = useState("");
  const [authPrefix, setAuthPrefix] = useState("");
  const [timeoutSeconds, setTimeoutSeconds] = useState("10");
  const [priority, setPriority] = useState("10");
  const [supportsTimings, setSupportsTimings] = useState(true);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const getProviderLabel = (type: LyricsApiProviderType): string => {
    switch (type) {
      case "lrclib":
        return t("lyricsApis.providerLrclib");
      case "lyrics_ovh":
        return t("lyricsApis.providerLyricsOvh");
      case "json_generico":
        return t("lyricsApis.providerGenericJson");
    }
  };

  const getPresetMeta = (type: LyricsApiProviderType) => {
    const base = PROVIDER_PRESET_BASE[type];
    switch (type) {
      case "lrclib":
        return { ...base, name: "LRCLIB", notes: t("lyricsApis.presetLrclibNotes") };
      case "lyrics_ovh":
        return { ...base, name: "Lyrics.ovh", notes: t("lyricsApis.presetLyricsOvhNotes") };
      case "json_generico":
        return {
          ...base,
          name: t("lyricsApis.presetGenericName"),
          notes: t("lyricsApis.presetGenericNotes"),
        };
    }
  };

  const loadSources = async () => {
    setLoading(true);
    try {
      const list = await api.listLyricsApiSources();
      setSources(list);
    } catch (err) {
      showErrorDialog(t("lyricsApis.loadError"), err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSources();
  }, []);

  const openCreateModal = (presetType: LyricsApiProviderType = "lrclib") => {
    const preset = getPresetMeta(presetType);
    setEditingSource(null);
    setProviderType(presetType);
    setName(
      presetType === "lrclib" && sources.some((s) => s.name === "LRCLIB")
        ? t("lyricsApis.lrclibCopyName")
        : preset.name
    );
    setBaseUrl(preset.baseUrl);
    setSearchPath(preset.searchPath);
    setApiKey("");
    setClearApiKey(false);
    setShowApiKey(false);
    setAuthHeader("");
    setAuthPrefix("");
    setTimeoutSeconds("10");
    setPriority(String((sources.length + 1) * 10));
    setSupportsTimings(preset.supportsTimings);
    setActive(true);
    setNotes(preset.notes);
    setModalOpen(true);
  };

  const openEditModal = (src: LyricsApiSource) => {
    setEditingSource(src);
    setProviderType(src.providerType);
    setName(src.name);
    setBaseUrl(src.baseUrl);
    setSearchPath(src.searchPath);
    setApiKey("");
    setClearApiKey(false);
    setShowApiKey(false);
    setAuthHeader(src.authHeader ?? "");
    setAuthPrefix(src.authPrefix ?? "");
    setTimeoutSeconds(String(src.timeoutSeconds));
    setPriority(String(src.priority));
    setSupportsTimings(src.supportsTimings);
    setActive(src.active);
    setNotes(src.notes ?? "");
    setModalOpen(true);
  };

  const handleProviderChange = (nextType: LyricsApiProviderType) => {
    setProviderType(nextType);
    if (!editingSource) {
      const preset = getPresetMeta(nextType);
      setBaseUrl(preset.baseUrl);
      setSearchPath(preset.searchPath);
      setSupportsTimings(preset.supportsTimings);
      if (
        !name.trim() ||
        PROVIDER_TYPES.some((type) => getPresetMeta(type).name === name)
      ) {
        setName(preset.name);
      }
      setNotes(preset.notes);
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !baseUrl.trim()) {
      showErrorDialog(t("lyricsApis.incompleteFieldsTitle"), t("lyricsApis.incompleteFieldsDesc"));
      return;
    }
    setSaving(true);
    try {
      await api.saveLyricsApiSource({
        uuid: editingSource?.uuid ?? null,
        name: name.trim(),
        providerType,
        baseUrl: baseUrl.trim(),
        searchPath: searchPath.trim(),
        apiKey: apiKey.trim() || null,
        clearApiKey,
        authHeader: authHeader.trim() || null,
        authPrefix: authPrefix || null,
        timeoutSeconds: Math.max(3, Math.min(30, Number(timeoutSeconds) || 10)),
        priority: Math.max(1, Math.min(999, Number(priority) || 10)),
        supportsTimings,
        active,
        notes: notes.trim() || null,
      });
      setModalOpen(false);
      await loadSources();
      notifySuccess(
        editingSource ? t("lyricsApis.sourceUpdated") : t("lyricsApis.sourceAdded"),
        t("lyricsApis.sourceSavedDesc", { name: name.trim() })
      );
    } catch (err) {
      showErrorDialog(t("lyricsApis.saveError"), err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSource = async (src: LyricsApiSource, nextActive: boolean) => {
    try {
      const updated = await api.toggleLyricsApiSource(src.uuid, nextActive);
      setSources((prev) => prev.map((s) => (s.uuid === updated.uuid ? updated : s)));
    } catch (err) {
      showErrorDialog(t("lyricsApis.toggleError"), err);
    }
  };

  const handleDeleteSource = async (src: LyricsApiSource) => {
    const ok = await confirmAction({
      title: t("lyricsApis.deleteConfirmTitle", { name: src.name }),
      description: t("lyricsApis.deleteConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteLyricsApiSource(src.uuid);
      setSources((prev) => prev.filter((s) => s.uuid !== src.uuid));
      notifySuccess(
        t("lyricsApis.deletedTitle"),
        t("lyricsApis.deletedDesc", { name: src.name })
      );
    } catch (err) {
      showErrorDialog(t("lyricsApis.deleteError"), err);
    }
  };

  const handleTestSource = async (src: LyricsApiSource) => {
    setTestingUuid(src.uuid);
    try {
      const res = await api.testLyricsApiSource(src.uuid);
      setTestResults((prev) => ({ ...prev, [src.uuid]: res }));
      if (res.ok) {
        notifySuccess(t("lyricsApis.testOkTitle", { name: src.name }), res.message);
      } else {
        showErrorDialog(t("lyricsApis.testErrorTitle", { name: src.name }), res.message);
      }
    } catch (err) {
      showErrorDialog(t("lyricsApis.testErrorTitle", { name: src.name }), err);
    } finally {
      setTestingUuid(null);
    }
  };

  return (
    <div className="surface-card h-full flex flex-col overflow-hidden">
      <div className="surface-card-header">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Globe className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold">{t("lyricsApis.title")}</h2>
          <Badge variant="outline" className="text-[10px]">
            {t("lyricsApis.adminOnly")}
          </Badge>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
              isOnline
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
            title={
              isOnline ? t("lyricsApis.onlineTitle") : t("lyricsApis.offlineTitle")
            }
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isOnline ? t("common.online") : t("common.offline")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadSources()}
            disabled={loading}
            title={t("lyricsApis.reloadSources")}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button size="sm" onClick={() => openCreateModal("lrclib")}>
            <Plus className="h-3.5 w-3.5" /> {t("lyricsApis.newSource")}
          </Button>
        </div>
      </div>

      <div className="p-5 space-y-5 flex-1 min-h-0 overflow-y-auto">
        {!isOnline && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-destructive">
            <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>{t("lyricsApis.offlineBannerTitle")}</strong>{" "}
              {t("lyricsApis.offlineBannerDesc")}
            </p>
          </div>
        )}
        {/* 1. Global feature switch synced with parametros_sistema */}
        <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-semibold flex items-center gap-2">
              <Globe className="h-3.5 w-3.5 text-primary" />
              <span>{t("lyricsApis.onlineSearchTitle")}</span>
              <Badge variant={webSearchEnabled ? "default" : "secondary"} className="text-[10px]">
                {webSearchEnabled ? t("lyricsApis.statusActive") : t("lyricsApis.statusDisabled")}
              </Badge>
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t("lyricsApis.onlineSearchDesc")}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-medium">{t("lyricsApis.enableSwitchLabel")}</div>
              <p className="text-[11px] text-muted-foreground">
                {t("lyricsApis.enableSwitchDescPrefix")}{" "}
                <code className="font-mono text-[10px]">busqueda_letras_web_habilitada</code>.
              </p>
            </div>
            <Switch
              checked={webSearchEnabled}
              disabled={togglingGlobal}
              onCheckedChange={async (checked) => {
                setTogglingGlobal(true);
                try {
                  await onToggleWebSearchEnabled(checked);
                } finally {
                  setTogglingGlobal(false);
                }
              }}
            />
          </div>

          {/* Legal & privacy note */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t("lyricsApis.legalNote")}</p>
          </div>
        </section>

        {/* 2. Configured API Sources */}
        <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-primary" />
                <span>{t("lyricsApis.configuredTitle")}</span>
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {t("lyricsApis.configuredDesc")}
              </p>
            </div>
            <span className="rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground tabular-nums">
              {sources.length}
            </span>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("lyricsApis.loadingSources")}
            </div>
          ) : sources.length === 0 ? (
            <div className="rounded-xl border border-border/70 bg-background/70">
              <EmptyState
                compact
                icon={<Globe className="h-6 w-6" />}
                title={t("lyricsApis.emptyTitle")}
                description={t("lyricsApis.emptyDesc")}
                action={
                  <Button size="sm" onClick={() => openCreateModal("lrclib")}>
                    <Plus className="h-3.5 w-3.5" /> {t("lyricsApis.addLrclib")}
                  </Button>
                }
              />
            </div>
          ) : (
            <>
            <div className="space-y-2.5">
              {sources
                .slice((page - 1) * pageSize, page * pageSize)
                .map((src) => {
                const testRes = testResults[src.uuid];
                const isTesting = testingUuid === src.uuid;
                return (
                  <div
                    key={src.uuid}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      src.active
                        ? "border-border/70 bg-background/80"
                        : "border-border/50 bg-background/40 opacity-75"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold">{src.name}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {src.providerType === "lrclib"
                              ? "LRCLIB"
                              : src.providerType === "lyrics_ovh"
                                ? "Lyrics.ovh"
                                : t("lyricsApis.badgeGenericJson")}
                          </Badge>
                          {src.supportsTimings && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                            >
                              <Clock className="h-3 w-3 mr-1" /> {t("lyricsApis.badgeTimings")}
                            </Badge>
                          )}
                          {src.hasApiKey && (
                            <Badge variant="outline" className="text-[10px]">
                              <KeyRound className="h-3 w-3 mr-1" />{" "}
                              {t("lyricsApis.badgeApiKey", {
                                masked: src.apiKeyMasked || "••••",
                              })}
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground">
                            {t("lyricsApis.priorityTimeout", {
                              priority: src.priority,
                              seconds: src.timeoutSeconds,
                            })}
                          </span>
                        </div>

                        <div className="font-mono text-[11px] text-muted-foreground break-all">
                          {src.baseUrl}
                          {src.searchPath}
                        </div>

                        {src.notes && (
                          <p className="text-[11px] text-muted-foreground">{src.notes}</p>
                        )}

                        {testRes && (
                          <div
                            className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] ${
                              testRes.ok
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-destructive/10 text-destructive"
                            }`}
                          >
                            {testRes.ok ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{testRes.message}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Switch
                          checked={src.active}
                          onCheckedChange={(checked) => void handleToggleSource(src, checked)}
                          title={
                            src.active
                              ? t("lyricsApis.deactivateSource")
                              : t("lyricsApis.activateSource")
                          }
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isTesting || !isOnline}
                          onClick={() => void handleTestSource(src)}
                          title={
                            isOnline
                              ? t("lyricsApis.testOnlineTitle")
                              : t("lyricsApis.testOfflineTitle")
                          }
                        >
                          {isTesting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Zap className="h-3.5 w-3.5" />
                          )}
                          {t("lyricsApis.testBtn")}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEditModal(src)}
                          title={t("lyricsApis.editSource")}
                        >
                          <SquarePen className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => void handleDeleteSource(src)}
                          title={t("lyricsApis.deleteSource")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded-xl border border-border/70 bg-background/70">
              <TablePagination
                totalItems={sources.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[5, 10, 20]}
              />
            </div>
            </>
          )}
        </section>
      </div>

      {/* Create / Edit API Source Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editingSource ? t("lyricsApis.modalEditTitle") : t("lyricsApis.modalCreateTitle")}
            </DialogTitle>
            <DialogDescription>{t("lyricsApis.modalDesc")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 overflow-y-auto pr-1 py-1 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldProviderType")}</Label>
                <Select
                  value={providerType}
                  onValueChange={(v) => handleProviderChange(v as LyricsApiProviderType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDER_TYPES.map((key) => (
                      <SelectItem key={key} value={key}>
                        {getProviderLabel(key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldVisibleName")}</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("lyricsApis.fieldVisibleNamePlaceholder")}
                />
              </div>
            </div>

            <div className="grid grid-cols-[1fr_160px] gap-3">
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldBaseUrl")}</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://lrclib.net"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldSearchPath")}</Label>
                <Input
                  value={searchPath}
                  onChange={(e) => setSearchPath(e.target.value)}
                  placeholder="/api/search"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-muted/25 p-3 space-y-3">
              <div className="text-[11px] font-semibold text-muted-foreground">
                {t("lyricsApis.authSectionTitle")}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("lyricsApis.fieldAuthHeader")}</Label>
                  <Input
                    value={authHeader}
                    onChange={(e) => setAuthHeader(e.target.value)}
                    placeholder={t("lyricsApis.fieldAuthHeaderPlaceholder")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("lyricsApis.fieldAuthPrefix")}</Label>
                  <Input
                    value={authPrefix}
                    onChange={(e) => setAuthPrefix(e.target.value)}
                    placeholder="Bearer "
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label>{t("lyricsApis.fieldApiKey")}</Label>
                  {editingSource?.hasApiKey && !clearApiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearApiKey(true);
                        setApiKey("");
                      }}
                      className="text-[10px] text-destructive hover:underline"
                    >
                      {t("lyricsApis.removeSavedKey", {
                        masked: editingSource.apiKeyMasked || "••••",
                      })}
                    </button>
                  )}
                  {editingSource?.hasApiKey && clearApiKey && (
                    <button
                      type="button"
                      onClick={() => setClearApiKey(false)}
                      className="text-[10px] text-primary hover:underline"
                    >
                      {t("lyricsApis.undoRemoveKey")}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    type={showApiKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      if (e.target.value.trim()) setClearApiKey(false);
                    }}
                    placeholder={
                      editingSource?.hasApiKey && !clearApiKey
                        ? t("lyricsApis.apiKeySavedPlaceholder", {
                            masked: editingSource.apiKeyMasked || "••••",
                          })
                        : t("lyricsApis.apiKeyPlaceholder")
                    }
                    className="pr-9"
                    clearable={false}
                  />
                  <button
                    type="button"
                    aria-label={
                      showApiKey ? t("lyricsApis.hideApiKey") : t("lyricsApis.showApiKey")
                    }
                    aria-pressed={showApiKey}
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground"
                  >
                    {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldPriority")}</Label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("lyricsApis.fieldTimeout")}</Label>
                <Input
                  type="number"
                  min={3}
                  max={30}
                  value={timeoutSeconds}
                  onChange={(e) => setTimeoutSeconds(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 px-3.5 py-2.5">
              <div>
                <div className="font-medium">{t("lyricsApis.supportsTimingsTitle")}</div>
                <p className="text-[11px] text-muted-foreground">
                  {t("lyricsApis.supportsTimingsDesc")}
                </p>
              </div>
              <Switch checked={supportsTimings} onCheckedChange={setSupportsTimings} />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 px-3.5 py-2.5">
              <div>
                <div className="font-medium">{t("lyricsApis.activeSourceTitle")}</div>
                <p className="text-[11px] text-muted-foreground">
                  {t("lyricsApis.activeSourceDesc")}
                </p>
              </div>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>

            <div className="space-y-1.5">
              <Label>{t("lyricsApis.fieldNotes")}</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("lyricsApis.fieldNotesPlaceholder")}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {editingSource ? t("lyricsApis.saveChanges") : t("lyricsApis.addSource")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
