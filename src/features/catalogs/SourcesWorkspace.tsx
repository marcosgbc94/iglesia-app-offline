import React, { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Eye,
  Globe,
  Hash,
  History,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Trash2,
  Type,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import type { SongSource, SongSourceFieldInput, SongSourceInput } from "@/types/models";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton, useDelayedLoading } from "@/components/ui/skeleton";
import { TablePagination } from "@/components/ui/table-pagination";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { formatRelativeTimeEs } from "@/lib/utils";

interface EditableField extends SongSourceFieldInput {
  tempId: string;
}

const DATA_TYPE_LABEL: Record<"text" | "number" | "url", string> = {
  text: "Texto",
  number: "Número",
  url: "URL",
};

export const SourcesWorkspace: React.FC = () => {
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);

  const [sources, setSources] = useState<SongSource[]>([]);
  const [loading, setLoading] = useState(false);
  const showLoading = useDelayedLoading(loading, 120);
  const [query, setQuery] = useState("");
  const [showTrash, setShowTrash] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    void api
      .listSystemParameters()
      .then((params) => {
        const p = params.find((x) => x.key === "paginacion_catalogos");
        const val = Number(p?.value);
        if (Number.isFinite(val) && val >= 5 && val <= 100) {
          setPageSize(Math.round(val));
        }
      })
      .catch(() => {});
  }, []);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"fisica" | "virtual">("fisica");
  const [baseUrl, setBaseUrl] = useState("");
  const [active, setActive] = useState(true);
  const [fields, setFields] = useState<EditableField[]>([]);

  const loadSources = async () => {
    setLoading(true);
    try {
      const list = await api.listSongSources(true, showTrash);
      setSources(list);
    } catch (err) {
      showErrorDialog("Error al cargar fuentes", String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSources();
  }, [showTrash]);

  const filteredSources = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.baseUrl ?? "").toLowerCase().includes(q) ||
        s.fields.some((f) => f.name.toLowerCase().includes(q))
    );
  }, [sources, query]);

  const paginatedSources = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSources.slice(start, start + pageSize);
  }, [filteredSources, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [query, showTrash]);

  const openCreateModal = () => {
    setEditingUuid(null);
    setName("");
    setKind("fisica");
    setBaseUrl("");
    setActive(true);
    setFields([
      {
        tempId: crypto.randomUUID(),
        uuid: null,
        name: "Número",
        dataType: "number",
        sortOrder: 1,
        searchable: true,
        showInList: true,
      },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (src: SongSource) => {
    setEditingUuid(src.uuid);
    setName(src.name);
    setKind(src.kind);
    setBaseUrl(src.baseUrl ?? "");
    setActive(src.active);
    setFields(
      src.fields.map((f, idx) => ({
        tempId: f.uuid || crypto.randomUUID(),
        uuid: f.uuid,
        name: f.name,
        dataType: f.dataType,
        sortOrder: f.sortOrder || idx + 1,
        searchable: f.searchable,
        showInList: f.showInList,
      }))
    );
    setModalOpen(true);
  };

  const addField = () => {
    setFields((prev) => [
      ...prev,
      {
        tempId: crypto.randomUUID(),
        uuid: null,
        name: "",
        dataType: kind === "virtual" ? "url" : "text",
        sortOrder: prev.length + 1,
        searchable: true,
        showInList: false,
      },
    ]);
  };

  const updateField = (tempId: string, patch: Partial<EditableField>) => {
    setFields((prev) => prev.map((f) => (f.tempId === tempId ? { ...f, ...patch } : f)));
  };

  const removeField = (tempId: string) => {
    setFields((prev) => prev.filter((f) => f.tempId !== tempId));
  };

  const handleToggleActive = async (src: SongSource, nextActive: boolean) => {
    try {
      await api.saveSongSource({
        uuid: src.uuid,
        name: src.name,
        kind: src.kind,
        baseUrl: src.baseUrl ?? null,
        active: nextActive,
        fields: src.fields.map((f, idx) => ({
          uuid: f.uuid,
          name: f.name,
          dataType: f.dataType,
          sortOrder: f.sortOrder || idx + 1,
          searchable: f.searchable,
          showInList: f.showInList,
        })),
      });
      notifySuccess(
        "Estado actualizado",
        `"${src.name}" ahora está ${nextActive ? "Activa" : "Inactiva"}.`
      );
      await loadSources();
    } catch (err) {
      showErrorDialog("No se pudo actualizar el estado", String(err));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showErrorDialog("Nombre requerido", "Ingresa un nombre para la fuente de canciones.");
      return;
    }
    const cleanedFields: SongSourceFieldInput[] = fields
      .map((f, idx) => ({
        uuid: f.uuid ?? null,
        name: f.name.trim(),
        dataType: f.dataType,
        sortOrder: idx + 1,
        searchable: f.searchable,
        showInList: f.showInList,
      }))
      .filter((f) => f.name.length > 0);

    const payload: SongSourceInput = {
      uuid: editingUuid,
      name: name.trim(),
      kind,
      baseUrl: kind === "virtual" && baseUrl.trim() ? baseUrl.trim() : null,
      active,
      fields: cleanedFields,
    };

    setSaving(true);
    try {
      await api.saveSongSource(payload);
      notifySuccess(editingUuid ? "Fuente actualizada" : "Fuente creada");
      setModalOpen(false);
      await loadSources();
    } catch (err) {
      showErrorDialog("No se pudo guardar la fuente", String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (src: SongSource) => {
    const ok = await confirmAction({
      title: `¿Eliminar fuente "${src.name}"?`,
      description:
        src.songCount > 0
          ? `Esta fuente está vinculada a ${src.songCount} canción(es). Se enviará a la papelera para conservar sus datos históricos y podrás restaurarla luego.`
          : "Esta fuente no tiene canciones vinculadas y se eliminará permanentemente.",
      confirmLabel: "Eliminar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSongSource(src.uuid);
      notifySuccess("Fuente eliminada");
      await loadSources();
    } catch (err) {
      showErrorDialog("No se pudo eliminar", String(err));
    }
  };

  const handleRestore = async (src: SongSource) => {
    try {
      await api.restoreSongSource(src.uuid);
      notifySuccess(`Fuente "${src.name}" restaurada`);
      await loadSources();
    } catch (err) {
      showErrorDialog("No se pudo restaurar", String(err));
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<BookMarked className="h-5 w-5" />}
        title="Fuentes de Canciones"
        subtitle="Define orígenes físicos (himnarios impresos, carpetas) o virtuales (sitios web, repositorios) con campos personalizables"
        action={
          !showTrash ? (
            <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              Nueva fuente
            </Button>
          ) : undefined
        }
      />

      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-2.5 min-w-0">
            <BookMarked className="h-4 w-4 text-primary shrink-0" />
            <h1 className="text-sm font-bold truncate">Fuentes registradas</h1>
            <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredSources.length}
            </span>
            {showTrash && (
              <span className="inline-flex items-center rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[11px] font-semibold">
                Papelera
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Input
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                !query ? (
                  <InputGroupAddon align="inline-end">
                    <ShortcutKbd combo={focusSearchShortcut} />
                  </InputGroupAddon>
                ) : undefined
              }
              groupClassName="w-64 rounded-full"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar fuente o campo..."
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setShowTrash((v) => !v)}
                  aria-label={showTrash ? "Volver a fuentes activas" : "Ver fuentes eliminadas"}
                  className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150 ${
                    showTrash
                      ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                      : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                  }`}
                >
                  <History className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {showTrash ? "Volver a fuentes vigentes" : "Ver fuentes en papelera"}
              </TooltipContent>
            </Tooltip>
          </div>
        </CardHeader>

        {/* Rounded Table Container (matches Settings tables) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Table Header */}
            <div className="surface-table-header grid grid-cols-[minmax(180px,1.2fr)_100px_minmax(220px,1.6fr)_90px_110px_84px] items-center gap-2">
              <div>Fuente</div>
              <div>Tipo</div>
              <div>Campos</div>
              <div className="text-center">Canciones</div>
              <div className="text-center">Estado</div>
              <div className="text-right">Acciones</div>
            </div>

            {/* Table Body */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
          {loading ? (
            showLoading ? (
              <div className="p-3">
                <TableSkeleton rows={5} cols={4} />
              </div>
            ) : (
              <div className="h-40" />
            )
          ) : filteredSources.length === 0 ? (
            <EmptyState
              icon={query ? <SearchX className="h-6 w-6" /> : <BookMarked className="h-6 w-6" />}
              title={
                query
                  ? "Sin coincidencias en tu búsqueda"
                  : showTrash
                    ? "La papelera de fuentes está vacía"
                    : "Aún no hay fuentes configuradas"
              }
              description={
                query
                  ? `No encontramos resultados para "${query.trim()}". Intenta con otro término.`
                  : showTrash
                    ? "Las fuentes eliminadas con canciones asociadas aparecerán aquí."
                    : "Crea una fuente física o virtual para clasificar el origen de tus canciones."
              }
              action={
                query ? (
                  <Button size="sm" variant="outline" onClick={() => setQuery("")}>
                    Limpiar búsqueda
                  </Button>
                ) : !showTrash ? (
                  <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
                    <Plus className="h-3.5 w-3.5" />
                    Crear primera fuente
                  </Button>
                ) : undefined
              }
            />
          ) : (
            paginatedSources.map((src) => (
              <div
                key={src.uuid}
                onContextMenu={(e) => {
                  const items: ContextMenuEntry[] = showTrash
                    ? [
                        {
                          label: "Restaurar fuente",
                          icon: <RotateCcw />,
                          onSelect: () => void handleRestore(src),
                        },
                      ]
                    : [
                        {
                          label: "Editar fuente",
                          icon: <SquarePen />,
                          onSelect: () => openEditModal(src),
                        },
                        {
                          label: src.active ? "Desactivar fuente" : "Activar fuente",
                          icon: <History />,
                          onSelect: () => void handleToggleActive(src, !src.active),
                        },
                        { type: "separator" },
                        {
                          label: "Eliminar fuente",
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => void handleDelete(src),
                        },
                      ];
                  openContextMenu(e, items, src.name);
                }}
                className="grid grid-cols-[minmax(180px,1.2fr)_100px_minmax(220px,1.6fr)_90px_110px_84px] items-center px-5 py-3 hover:bg-accent/40 transition-colors gap-2"
              >
                {/* Fuente */}
                <div className="min-w-0 pr-2">
                  <div className="font-semibold text-sm truncate">{src.name}</div>
                  {src.kind === "virtual" && src.baseUrl ? (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                      <Link2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{src.baseUrl}</span>
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      Actualizado {formatRelativeTimeEs(src.updatedAt)}
                    </div>
                  )}
                </div>

                {/* Tipo */}
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                      src.kind === "virtual"
                        ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                    }`}
                  >
                    {src.kind === "virtual" ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <BookOpen className="h-3 w-3" />
                    )}
                    {src.kind === "virtual" ? "Virtual" : "Física"}
                  </span>
                </div>

                {/* Campos */}
                <div className="flex flex-wrap gap-1.5 min-w-0">
                  {src.fields.length === 0 ? (
                    <span className="text-xs text-muted-foreground italic">Sin campos</span>
                  ) : (
                    src.fields.map((f) => (
                      <span
                        key={f.uuid}
                        className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px]"
                      >
                        {f.dataType === "number" ? (
                          <Hash className="h-3 w-3 text-muted-foreground" />
                        ) : f.dataType === "url" ? (
                          <Link2 className="h-3 w-3 text-muted-foreground" />
                        ) : (
                          <Type className="h-3 w-3 text-muted-foreground" />
                        )}
                        <span className="font-medium">{f.name}</span>
                        {f.searchable && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Search className="h-3 w-3 text-primary" />
                            </TooltipTrigger>
                            <TooltipContent>Buscable y visible en listado</TooltipContent>
                          </Tooltip>
                        )}
                        {f.showInList && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Eye className="h-3 w-3 text-emerald-500" />
                            </TooltipTrigger>
                            <TooltipContent>Visible en portada de proyección</TooltipContent>
                          </Tooltip>
                        )}
                      </span>
                    ))
                  )}
                </div>

                {/* Canciones */}
                <div className="text-center">
                  <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums">
                    {src.songCount}
                  </span>
                </div>

                {/* Estado */}
                <div className="flex items-center justify-center gap-2">
                  {showTrash ? (
                    <span className="text-[11px] font-medium text-destructive">Eliminada</span>
                  ) : (
                    <>
                      <Switch
                        checked={src.active}
                        onCheckedChange={(v) => void handleToggleActive(src, v)}
                      />
                      <span className="text-[11px] text-muted-foreground">
                        {src.active ? "Activa" : "Inactiva"}
                      </span>
                    </>
                  )}
                </div>

                {/* Acciones */}
                <div className="flex items-center justify-end gap-1">
                  {showTrash ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-600"
                          onClick={() => void handleRestore(src)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Restaurar fuente</TooltipContent>
                    </Tooltip>
                  ) : (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => openEditModal(src)}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Editar fuente</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => void handleDelete(src)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Eliminar fuente</TooltipContent>
                      </Tooltip>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

            <div className="border-t border-border/60 bg-muted/15">
              <TablePagination
                totalItems={filteredSources.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Create / Edit Source Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editingUuid ? "Editar fuente de canciones" : "Nueva fuente de canciones"}
            </DialogTitle>
            <DialogDescription>
              Configura el tipo de origen y los campos que cada canción podrá registrar para esta fuente.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1.5">
                <Label className="block">Nombre de la fuente *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Himnario Impreso, CCLI SongSelect, Sonidos.com..."
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="block">Tipo de fuente</Label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5 border border-border/60 h-8">
                  <button
                    type="button"
                    onClick={() => setKind("fisica")}
                    className={`flex items-center justify-center gap-1.5 h-full rounded-md text-xs font-semibold transition-colors ${
                      kind === "fisica"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Física
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind("virtual")}
                    className={`flex items-center justify-center gap-1.5 h-full rounded-md text-xs font-semibold transition-colors ${
                      kind === "virtual"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Virtual
                  </button>
                </div>
              </div>
            </div>

            {kind === "virtual" && (
              <div className="space-y-1.5">
                <Label>URL base del sitio (opcional)</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://ejemplo.com"
                  leftIcon={<Link2 className="h-4 w-4" />}
                />
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
              <div>
                <div className="text-xs font-medium">Fuente activa</div>
                <div className="text-[11px] text-muted-foreground">
                  Si se desactiva, no aparecerá al asignar fuentes en canciones nuevas.
                </div>
              </div>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>

            {/* Dynamic Fields */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">Campos de referencia</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Controla qué campos se buscan y muestran en el listado, y cuáles aparecen en la portada de proyección.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addField}>
                  <Plus className="h-3.5 w-3.5" />
                  Agregar campo
                </Button>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Sin campos. Haz clic en "Agregar campo" para definir Página, Número, URL específica, etc.
                </div>
              ) : (
                <div className="space-y-2">
                  {fields.map((field, index) => (
                    <div
                      key={field.tempId}
                      className="rounded-lg border border-border/70 bg-card p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px_auto] gap-2 items-center">
                        <Input
                          value={field.name}
                          onChange={(e) => updateField(field.tempId, { name: e.target.value })}
                          placeholder={`Nombre del campo ${index + 1} (ej. Página, URL canción)`}
                        />
                        <select
                          className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                          value={field.dataType}
                          onChange={(e) =>
                            updateField(field.tempId, {
                              dataType: e.target.value as "text" | "number" | "url",
                            })
                          }
                        >
                          <option value="text">{DATA_TYPE_LABEL.text}</option>
                          <option value="number">{DATA_TYPE_LABEL.number}</option>
                          <option value="url">{DATA_TYPE_LABEL.url}</option>
                        </select>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => removeField(field.tempId)}
                          title="Quitar campo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center gap-5 pt-0.5">
                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <Switch
                            checked={field.searchable}
                            onCheckedChange={(v) => updateField(field.tempId, { searchable: v })}
                          />
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Search className="h-3 w-3 text-primary" />
                            Buscar y mostrar en listado
                          </span>
                        </label>
                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <Switch
                            checked={field.showInList}
                            onCheckedChange={(v) => updateField(field.tempId, { showInList: v })}
                          />
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Eye className="h-3 w-3 text-emerald-500" />
                            Mostrar en portada
                          </span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Guardando..." : "Guardar fuente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
