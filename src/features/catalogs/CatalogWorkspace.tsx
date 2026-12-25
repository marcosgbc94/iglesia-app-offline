import React, { useEffect, useMemo, useState } from "react";
import {
  Disc3,
  Globe,
  History,
  Layers,
  Mic2,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Tags,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { TablePagination } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatLocalDateTimeEs, formatRelativeTimeEs } from "@/lib/utils";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { useAppStore } from "@/stores/useAppStore";

export type CatalogKind = "authors" | "tags" | "languages" | "songTypes" | "musicGenres";

interface CatalogItem {
  uuid: string;
  name: string;
  color?: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

const PRESET_TAG_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#64748b",
];

const CATALOG_META: Record<
  CatalogKind,
  {
    pageTitle: string;
    pageSubtitle: string;
    listTitle: string;
    singular: string;
    filterPlaceholder: string;
    placeholder: string;
    icon: React.ReactNode;
    headerIcon: React.ReactNode;
  }
> = {
  authors: {
    pageTitle: "Autores e Intérpretes",
    pageSubtitle: "Gestiona compositores, ministerios e intérpretes del himnario",
    listTitle: "Autores / Intérpretes registrados",
    singular: "autor o intérprete",
    filterPlaceholder: "Filtrar autores...",
    placeholder: "Ej. Marcos Witt, Hillsong, John Newton...",
    icon: <Mic2 className="h-4 w-4 text-primary" />,
    headerIcon: <Mic2 className="h-5 w-5" />,
  },
  tags: {
    pageTitle: "Etiquetas (Tags)",
    pageSubtitle: "Clasifica canciones por temática, momento del culto o estilo",
    listTitle: "Tags / Tópicos registrados",
    singular: "etiqueta",
    filterPlaceholder: "Filtrar tópicos...",
    placeholder: "Ej. Santa Cena, Navidad, Adoración...",
    icon: <Tags className="h-4 w-4 text-primary" />,
    headerIcon: <Tags className="h-5 w-5" />,
  },
  languages: {
    pageTitle: "Idiomas",
    pageSubtitle: "Idiomas disponibles para clasificar las canciones del himnario",
    listTitle: "Idiomas registrados",
    singular: "idioma",
    filterPlaceholder: "Filtrar idiomas...",
    placeholder: "Ej. Español, Inglés, Portugués...",
    icon: <Globe className="h-4 w-4 text-primary" />,
    headerIcon: <Globe className="h-5 w-5" />,
  },
  songTypes: {
    pageTitle: "Tipos de Canción",
    pageSubtitle: "Categorías estructurales del catálogo (Alabanza, Himno, Coro, etc.)",
    listTitle: "Tipos de canción registrados",
    singular: "tipo de canción",
    filterPlaceholder: "Filtrar tipos...",
    placeholder: "Ej. Alabanza, Adoración, Himno...",
    icon: <Layers className="h-4 w-4 text-primary" />,
    headerIcon: <Layers className="h-5 w-5" />,
  },
  musicGenres: {
    pageTitle: "Estilos / Géneros Musicales",
    pageSubtitle: "Clasifica canciones por estilo musical (Balada, Góspel, Contemporáneo, Acústico, etc.)",
    listTitle: "Estilos / Géneros registrados",
    singular: "estilo o género musical",
    filterPlaceholder: "Filtrar estilos o géneros...",
    placeholder: "Ej. Contemporáneo, Balada, Góspel, Rock Cristiano...",
    icon: <Disc3 className="h-4 w-4 text-primary" />,
    headerIcon: <Disc3 className="h-5 w-5" />,
  },
};

interface CatalogWorkspaceProps {
  kind: CatalogKind;
}

export const CatalogWorkspace: React.FC<CatalogWorkspaceProps> = ({ kind }) => {
  const { activeUser } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const isAdmin = activeUser?.role === "Administrator";
  const meta = CATALOG_META[kind];
  const isTag = kind === "tags";
  const hasColor = kind === "tags" || kind === "songTypes";

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Add-only form state (left floating container)
  const [addName, setAddName] = useState("");
  const [addColor, setAddColor] = useState("#3b82f6");
  const [addActive, setAddActive] = useState(true);
  const [adding, setAdding] = useState(false);

  // Edit modal state
  const [editItem, setEditItem] = useState<CatalogItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("#3b82f6");
  const [editActive, setEditActive] = useState(true);
  const [updating, setUpdating] = useState(false);

  const loadItems = async (deletedMode = showDeleted) => {
    try {
      const onlyDeleted = isAdmin && deletedMode;
      if (kind === "authors") {
        setItems(await api.listAuthors(true, onlyDeleted));
      } else if (kind === "tags") {
        setItems(await api.listTags(true, onlyDeleted));
      } else if (kind === "languages") {
        setItems(await api.listLanguages(true, onlyDeleted));
      } else if (kind === "musicGenres") {
        setItems(await api.listMusicGenres(true, onlyDeleted));
      } else {
        setItems(await api.listSongTypes(true, onlyDeleted));
      }
    } catch (err) {
      showErrorDialog(`Error al cargar ${meta.listTitle.toLowerCase()}`, err);
    }
  };

  useEffect(() => {
    setAddName("");
    setAddColor("#3b82f6");
    setAddActive(true);
    setEditItem(null);
    setSearch("");
    setShowDeleted(false);
    setPage(1);
    void loadItems(false);
  }, [kind]);

  useEffect(() => {
    setPage(1);
    void loadItems(showDeleted);
  }, [showDeleted]);

  // Close edit modal on Escape
  useEffect(() => {
    if (!editItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditItem(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editItem]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, search]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  const saveRecord = async (uuid: string | null, name: string, color: string, active: boolean) => {
    if (kind === "authors") {
      await api.saveAuthor(uuid, name, active);
    } else if (kind === "tags") {
      await api.saveTag(uuid, name, color, active);
    } else if (kind === "languages") {
      await api.saveLanguage(uuid, name, active);
    } else if (kind === "musicGenres") {
      await api.saveMusicGenre(uuid, name, active);
    } else {
      await api.saveSongType(uuid, name, color, active);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = addName.trim();
    if (!clean) return;
    const confirmed = await confirmAction({
      title: `¿Agregar ${meta.singular}?`,
      description: `Se agregará "${clean}" al catálogo con estado ${addActive ? "Activo" : "Inactivo"}.`,
      confirmLabel: "Agregar",
    });
    if (!confirmed) return;

    setAdding(true);
    try {
      await saveRecord(null, clean, addColor, addActive);
      notifySuccess(
        "Registro guardado",
        `"${clean}" se agregó correctamente (${addActive ? "Activo" : "Inactivo"}).`
      );
      setAddName("");
      setAddColor("#3b82f6");
      setAddActive(true);
      await loadItems();
    } catch (err) {
      showErrorDialog(`No se pudo agregar ${meta.singular}`, err);
    } finally {
      setAdding(false);
    }
  };

  const openEditModal = (item: CatalogItem) => {
    setEditItem(item);
    setEditName(item.name);
    setEditColor(item.color || "#3b82f6");
    setEditActive(item.active);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const clean = editName.trim();
    if (!clean) return;

    const confirmed = await confirmAction({
      title: `¿Guardar cambios en ${meta.singular}?`,
      description: `Se actualizará "${clean}" con estado ${editActive ? "Activo" : "Inactivo"}.`,
      confirmLabel: "Guardar cambios",
    });
    if (!confirmed) return;

    setUpdating(true);
    try {
      await saveRecord(editItem.uuid, clean, editColor, editActive);
      notifySuccess(
        "Registro actualizado",
        `"${clean}" se actualizó correctamente (${editActive ? "Activo" : "Inactivo"}).`
      );
      setEditItem(null);
      await loadItems();
    } catch (err) {
      showErrorDialog(`No se pudo actualizar ${meta.singular}`, err);
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleActive = async (item: CatalogItem, nextActive: boolean) => {
    const confirmed = await confirmAction({
      title: nextActive ? `¿Activar "${item.name}"?` : `¿Desactivar "${item.name}"?`,
      description: nextActive
        ? `"${item.name}" volverá a estar disponible para seleccionar en las canciones.`
        : `"${item.name}" quedará inactivo y oculto en los formularios de canciones.`,
      confirmLabel: nextActive ? "Activar" : "Desactivar",
    });
    if (!confirmed) return;
    try {
      await saveRecord(item.uuid, item.name, item.color || "#3b82f6", nextActive);
      notifySuccess(
        "Estado actualizado",
        `"${item.name}" ahora está ${nextActive ? "Activo" : "Inactivo"}.`
      );
      await loadItems();
    } catch (err) {
      showErrorDialog("Error al actualizar estado", err);
    }
  };

  const handleDelete = async (item: CatalogItem) => {
    const confirmed = await confirmAction({
      title: `¿Dar de baja "${item.name}"?`,
      description: `Se cambiará su vigencia a inactiva (eliminado virtual) y dejará de mostrarse en el listado.`,
      confirmLabel: "Dar de baja",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      if (kind === "authors") {
        await api.deleteAuthor(item.uuid);
      } else if (kind === "tags") {
        await api.deleteTag(item.uuid);
      } else if (kind === "languages") {
        await api.deleteLanguage(item.uuid);
      } else if (kind === "musicGenres") {
        await api.deleteMusicGenre(item.uuid);
      } else {
        await api.deleteSongType(item.uuid);
      }
      if (editItem?.uuid === item.uuid) setEditItem(null);
      notifySuccess("Registro dado de baja", `"${item.name}" cambió su vigencia.`);
      await loadItems();
    } catch (err) {
      showErrorDialog("Error al dar de baja", err);
    }
  };

  const handleRestore = async (item: CatalogItem) => {
    const confirmed = await confirmAction({
      title: `¿Restaurar "${item.name}"?`,
      description: `Se volverá a activar la vigencia de "${item.name}" en el catálogo.`,
      confirmLabel: "Restaurar",
    });
    if (!confirmed) return;
    try {
      if (kind === "authors") {
        await api.restoreAuthor(item.uuid);
      } else if (kind === "tags") {
        await api.restoreTag(item.uuid);
      } else if (kind === "languages") {
        await api.restoreLanguage(item.uuid);
      } else if (kind === "musicGenres") {
        await api.restoreMusicGenre(item.uuid);
      } else {
        await api.restoreSongType(item.uuid);
      }
      notifySuccess("Registro restaurado", `"${item.name}" vuelve a estar vigente.`);
      await loadItems(true);
    } catch (err) {
      showErrorDialog("Error al restaurar registro", err);
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={meta.headerIcon}
        title={meta.pageTitle}
        subtitle={meta.pageSubtitle}
      />

      <div className="flex-1 grid grid-cols-[minmax(0,1fr)_clamp(320px,24vw,440px)] gap-6 overflow-hidden">
      {/* RIGHT: Floating Add-Only Container (shadcn/ui Card) */}
      <aside className="order-2 h-full overflow-y-auto">
        <Card>
          <form onSubmit={handleAddSubmit}>
            <CardHeader>
              <div className="flex items-center gap-2.5 min-w-0">
                <PlusCircle className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">Agregar {meta.singular}</CardTitle>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="catalog-add-name">Nombre *</Label>
                <Input
                  id="catalog-add-name"
                  leftIcon={meta.icon}
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder={meta.placeholder}
                  required
                  autoFocus
                />
              </div>

              {hasColor && (
                <div className="space-y-2">
                  <Label className="block">Color de etiqueta</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={addColor}
                      onChange={(e) => setAddColor(e.target.value)}
                      className="h-8 w-12 rounded-md border border-input cursor-pointer bg-background"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {PRESET_TAG_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setAddColor(hex)}
                          className={`h-5 w-5 rounded-full transition-transform ${
                            addColor.toLowerCase() === hex ? "scale-110 ring-2 ring-ring ring-offset-1" : ""
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="pt-1">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border"
                      style={{
                        backgroundColor: `${addColor}22`,
                        borderColor: `${addColor}55`,
                        color: addColor,
                      }}
                    >
                      #{addName.trim() || "Vista previa"}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-medium">Estado</div>
                  <div className="text-[11px] text-muted-foreground">
                    {addActive ? "Activo" : "Inactivo"}
                  </div>
                </div>
                <Switch
                  checked={addActive}
                  onCheckedChange={setAddActive}
                  aria-label="Estado activo"
                />
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" size="sm" disabled={adding || !addName.trim()}>
                <Plus className="h-3.5 w-3.5" /> Agregar
              </Button>
            </CardFooter>
          </form>
        </Card>
      </aside>

      {/* LEFT: Floating Table Card Container (shadcn/ui Card) */}
      <Card className="order-1 h-full flex flex-col">
        {/* Card Header: Title + count on left, pill search + Admin history icon on right */}
        <CardHeader>
          <div className="flex items-center gap-2.5 min-w-0">
            {meta.icon}
            <h1 className="text-sm font-bold truncate">{meta.listTitle}</h1>
            <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredItems.length}
            </span>
            {showDeleted && (
              <span className="inline-flex items-center rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[11px] font-semibold">
                Eliminados
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Input
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                <InputGroupAddon align="inline-end">
                  <ShortcutKbd combo={focusSearchShortcut} />
                </InputGroupAddon>
              }
              groupClassName="w-64 rounded-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={meta.filterPlaceholder}
            />
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowDeleted((v) => !v)}
                title={showDeleted ? "Volver a registros vigentes" : "Ver registros eliminados"}
                aria-label={showDeleted ? "Volver a registros vigentes" : "Ver registros eliminados"}
                className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150 ${
                  showDeleted
                    ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                    : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                }`}
              >
                <History className="h-4 w-4" />
              </button>
            )}
          </div>
        </CardHeader>

        {/* Rounded Table Container (matches Settings tables) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Table Column Headers */}
            <div className="surface-table-header grid grid-cols-[1fr_100px_140px_90px] items-center">
              <div>Nombre</div>
              <div className="text-center">Canciones</div>
              <div className="text-center">Estado</div>
              <div className="text-right">Acciones</div>
            </div>

            {/* Scrollable Table Body */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
          {paginatedItems.length === 0 ? (
            <EmptyState
              icon={
                search.trim() ? (
                  <SearchX className="h-6 w-6" />
                ) : kind === "authors" ? (
                  <Mic2 className="h-6 w-6" />
                ) : kind === "tags" ? (
                  <Tags className="h-6 w-6" />
                ) : kind === "languages" ? (
                  <Globe className="h-6 w-6" />
                ) : (
                  <Layers className="h-6 w-6" />
                )
              }
              title={
                search.trim()
                  ? "Sin coincidencias en tu búsqueda"
                  : `Aún no hay ${meta.listTitle.toLowerCase()}`
              }
              description={
                search.trim()
                  ? `No encontramos resultados para "${search.trim()}". Intenta con otro término.`
                  : `Usa el panel izquierdo para agregar tu primer ${meta.singular}.`
              }
              action={
                search.trim() ? (
                  <Button size="sm" variant="outline" onClick={() => setSearch("")}>
                    Limpiar búsqueda
                  </Button>
                ) : undefined
              }
            />
          ) : (
            paginatedItems.map((item) => {
              const tagColor = item.color || "#3b82f6";
              return (
                <div
                  key={item.uuid}
                  onContextMenu={(e) => {
                    const items: ContextMenuEntry[] = showDeleted
                      ? [
                          {
                            label: "Restaurar registro",
                            icon: <RotateCcw />,
                            onSelect: () => void handleRestore(item),
                          },
                        ]
                      : [
                          {
                            label: "Editar",
                            icon: <SquarePen />,
                            onSelect: () => openEditModal(item),
                          },
                          {
                            label: item.active ? "Desactivar" : "Activar",
                            icon: <History />,
                            onSelect: () => void handleToggleActive(item, !item.active),
                          },
                          { type: "separator" },
                          {
                            label: "Eliminar",
                            icon: <Trash2 />,
                            destructive: true,
                            onSelect: () => void handleDelete(item),
                          },
                        ];
                    openContextMenu(e, items, isTag ? `#${item.name}` : item.name);
                  }}
                  className="grid grid-cols-[1fr_100px_140px_90px] items-center px-5 py-3 hover:bg-accent/40 transition-colors"
                >
                  {/* NAME */}
                  <div className="min-w-0 pr-3">
                    {hasColor ? (
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border max-w-full truncate"
                        style={{
                          backgroundColor: `${tagColor}22`,
                          borderColor: `${tagColor}55`,
                          color: tagColor,
                        }}
                      >
                        {isTag ? `#${item.name}` : item.name}
                      </span>
                    ) : (
                      <span
                        className={`text-xs font-medium truncate block ${
                          !item.active ? "text-muted-foreground line-through" : ""
                        }`}
                      >
                        {item.name}
                      </span>
                    )}
                  </div>

                  {/* SONGS COUNT */}
                  <div className="flex justify-center">
                    <span className="inline-flex items-center justify-center min-w-[26px] rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                      {item.songCount}
                    </span>
                  </div>

                  {/* STATUS (Compact Switch + Pill, or Deleted pill with audit tooltip) */}
                  <div className="flex items-center justify-center gap-2">
                    {showDeleted ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium border bg-destructive/10 text-destructive border-destructive/30 cursor-help">
                            Dado de baja
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="space-y-1 max-w-[240px]">
                          <div className="font-semibold text-destructive">
                            Eliminado {formatRelativeTimeEs(item.deletedAt)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Fecha: <span className="text-foreground">{formatLocalDateTimeEs(item.deletedAt)}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Por:{" "}
                            <span className="text-foreground font-medium">
                              {item.deletedByName || "Usuario no registrado"}
                            </span>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <>
                        <Switch
                          checked={item.active}
                          onCheckedChange={(checked) => void handleToggleActive(item, checked)}
                          aria-label={`Estado de ${item.name}`}
                        />
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                            item.active
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {item.active ? "Activo" : "Inactivo"}
                        </span>
                      </>
                    )}
                  </div>

                  {/* ACTIONS */}
                  <div className="flex items-center justify-end gap-1">
                    {showDeleted ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                        title="Restaurar registro"
                        onClick={() => void handleRestore(item)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Editar"
                          onClick={() => openEditModal(item)}
                        >
                          <SquarePen className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title="Dar de baja"
                          onClick={() => void handleDelete(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

            {/* Pagination Footer */}
            <div className="border-t border-border/60 bg-muted/15">
              <TablePagination
                totalItems={filteredItems.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </div>
        </div>
      </Card>
      </div>

      {/* EDIT MODAL DIALOG (shadcn/ui Dialog) */}
      <Dialog open={Boolean(editItem)} onOpenChange={(open) => !open && setEditItem(null)}>
        <DialogContent>
          {editItem && (
            <>
              <DialogHeader>
                <DialogTitle>Editar {meta.singular}</DialogTitle>
                <DialogDescription>Modifica los campos y guarda los cambios</DialogDescription>
              </DialogHeader>

              <form onSubmit={handleEditSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="catalog-edit-name">Nombre *</Label>
                  <Input
                    id="catalog-edit-name"
                    leftIcon={meta.icon}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={meta.placeholder}
                    required
                    autoFocus
                  />
                </div>

                {hasColor && (
                  <div className="space-y-2">
                    <Label className="block">Color de etiqueta</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        className="h-8 w-12 rounded-md border border-input cursor-pointer bg-background"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {PRESET_TAG_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setEditColor(hex)}
                            className={`h-5 w-5 rounded-full transition-transform ${
                              editColor.toLowerCase() === hex ? "scale-110 ring-2 ring-ring ring-offset-1" : ""
                            }`}
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="pt-1">
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border"
                        style={{
                          backgroundColor: `${editColor}22`,
                          borderColor: `${editColor}55`,
                          color: editColor,
                        }}
                      >
                        #{editName.trim() || "Vista previa"}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-medium">Estado</div>
                    <div className="text-[11px] text-muted-foreground">
                      {editActive ? "Activo" : "Inactivo"}
                    </div>
                  </div>
                  <Switch
                    checked={editActive}
                    onCheckedChange={setEditActive}
                    aria-label="Estado activo"
                  />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditItem(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" size="sm" disabled={updating || !editName.trim()}>
                    <Save className="h-3.5 w-3.5" /> Guardar cambios
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
