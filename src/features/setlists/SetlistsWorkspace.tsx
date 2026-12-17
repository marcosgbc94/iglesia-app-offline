import React, { useEffect, useState } from "react";
import { Calendar, Copy, ListMusic, Play, Plus, Printer, Trash2 } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { buildSongSlideSequence } from "@/lib/slides";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { TablePagination } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import type { Setlist, SongSummary } from "@/types/models";

export const SetlistsWorkspace: React.FC = () => {
  const { activeUser, church, setActiveTab, setSelectedSongUuid } = useAppStore();
  const { projectSlides, quickQueue, removeFromQuickQueue, clearQuickQueue } = useProjectionStore();
  const canEdit = activeUser?.role === "Administrator" || activeUser?.role === "Editor";

  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [setlistPage, setSetlistPage] = useState(1);
  const setlistPageSize = 10;
  const [selected, setSelected] = useState<Setlist | null>(null);
  const [allSongs, setAllSongs] = useState<SongSummary[]>([]);
  const [newName, setNewName] = useState("");
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [lists, songs] = await Promise.all([
      api.listSetlists(),
      api.searchSongs({}),
    ]);
    setSetlists(lists);
    setAllSongs(songs);
    if (selected) {
      setSelected(lists.find((l) => l.uuid === selected.uuid) ?? lists[0] ?? null);
    } else if (lists.length > 0) {
      setSelected(lists[0]);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateSetlist = async () => {
    if (!newName.trim()) return;
    const ok = await confirmAction({
      title: "¿Crear lista de culto?",
      description: `Se creará la lista "${newName.trim()}" (${newDate || "sin fecha"}).`,
      confirmLabel: "Crear",
    });
    if (!ok) return;
    try {
      const saved = await api.saveSetlist({
        name: newName.trim(),
        serviceDate: newDate || null,
        items: [],
      });
      setNewName("");
      setSelected(saved);
      notifySuccess("Lista de culto creada", `"${saved.name}" está lista para agregar canciones.`);
      await loadAll();
    } catch (err) {
      showErrorDialog("Error al crear lista de culto", err);
    }
  };

  const handleAddSong = async (songUuid: string) => {
    if (!selected) return;
    const items = [
      ...selected.items.map((i) => ({
        songUuid: i.songUuid,
        transposeSemitones: i.transposeSemitones,
        notes: i.notes,
      })),
      { songUuid, transposeSemitones: 0, notes: null },
    ];
    const updated = await api.saveSetlist({
      uuid: selected.uuid,
      name: selected.name,
      serviceDate: selected.serviceDate,
      items,
    });
    setSelected(updated);
    await loadAll();
  };

  const handleUpdateTranspose = async (idx: number, delta: number) => {
    if (!selected) return;
    const items = selected.items.map((item, i) => ({
      songUuid: item.songUuid,
      transposeSemitones:
        i === idx ? Math.max(-11, Math.min(11, item.transposeSemitones + delta)) : item.transposeSemitones,
      notes: item.notes,
    }));
    const updated = await api.saveSetlist({
      uuid: selected.uuid,
      name: selected.name,
      serviceDate: selected.serviceDate,
      items,
    });
    setSelected(updated);
    await loadAll();
  };

  const handleRemoveItem = async (idx: number) => {
    if (!selected) return;
    const songTitle = selected.items[idx]?.songTitle ?? "esta canción";
    const ok = await confirmAction({
      title: "¿Quitar canción de la lista?",
      description: `Se quitará "${songTitle}" de la lista "${selected.name}".`,
      confirmLabel: "Quitar",
      variant: "destructive",
    });
    if (!ok) return;
    const items = selected.items
      .filter((_, i) => i !== idx)
      .map((item) => ({
        songUuid: item.songUuid,
        transposeSemitones: item.transposeSemitones,
        notes: item.notes,
      }));
    const updated = await api.saveSetlist({
      uuid: selected.uuid,
      name: selected.name,
      serviceDate: selected.serviceDate,
      items,
    });
    setSelected(updated);
    await loadAll();
  };

  const handleLaunchSong = async (songUuid: string, transpose = 0) => {
    const song = await api.getSong(songUuid);
    const slides = buildSongSlideSequence(song, church?.ccliNumber);
    setSelectedSongUuid(song.uuid);
    projectSlides("song", slides, 0, {
      songTitle: song.title,
      songTone: song.toneName,
      transposeSemitones: transpose,
    });
    setActiveTab("hymnal");
  };

  const handleCopyWhatsapp = async () => {
    if (!selected) return;
    const text = await api.exportSetlistWhatsapp(selected.uuid);
    await navigator.clipboard.writeText(text);
    notifySuccess("Copiado para WhatsApp", `Resumen de "${selected.name}" copiado al portapapeles.`);
    setStatusMsg("Resumen copiado para WhatsApp.");
    window.setTimeout(() => setStatusMsg(null), 2500);
  };

  return (
    <div className="h-full w-full grid grid-cols-[290px_1fr_300px] overflow-hidden">
      {/* Left: Setlists + Quick Queue */}
      <section className="h-full border-r flex flex-col overflow-hidden bg-card/40">
        <div className="p-3 border-b space-y-2 shrink-0">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Listas de Culto
          </h2>
          {canEdit && (
            <div className="space-y-1.5">
              <Input
                leftIcon={<ListMusic />}
                placeholder="Nombre del culto (ej. Domingo AM)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <div className="flex gap-1.5">
                <Input leftIcon={<Calendar />} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                <Button size="sm" onClick={handleCreateSetlist}>
                  <Plus className="h-3.5 w-3.5" /> Crear
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y">
          {setlists
            .slice((setlistPage - 1) * setlistPageSize, setlistPage * setlistPageSize)
            .map((list) => (
            <div
              key={list.uuid}
              onClick={() => setSelected(list)}
              className={`p-3 cursor-pointer flex items-center justify-between ${
                selected?.uuid === list.uuid ? "bg-primary/12 border-l-2 border-l-primary" : "hover:bg-accent/50"
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{list.name}</div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Calendar className="h-3 w-3" />
                  <span>{list.serviceDate || "Sin fecha"}</span>
                  <span>• {list.items.length} canciones</span>
                </div>
              </div>
              {canEdit && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={async (e) => {
                    e.stopPropagation();
                    const ok = await confirmAction({
                      title: `¿Eliminar lista "${list.name}"?`,
                      description: "Esta acción eliminará la lista de culto seleccionada.",
                      confirmLabel: "Eliminar",
                      variant: "destructive",
                    });
                    if (!ok) return;
                    try {
                      await api.deleteSetlist(list.uuid);
                      notifySuccess("Lista eliminada", `"${list.name}" fue eliminada.`);
                      await loadAll();
                    } catch (err) {
                      showErrorDialog("Error al eliminar lista", err);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </div>

        <TablePagination
          totalItems={setlists.length}
          page={setlistPage}
          pageSize={setlistPageSize}
          onPageChange={setSetlistPage}
          compact
        />

        {/* Temporary Quick Queue */}
        <div className="border-t p-3 space-y-2 bg-muted/30 max-h-52 overflow-y-auto shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Lista Rápida Temporal ({quickQueue.length})
            </span>
            {quickQueue.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: "¿Limpiar lista rápida temporal?",
                    description: "Se vaciarán todas las canciones de la lista rápida temporal.",
                    confirmLabel: "Limpiar",
                    variant: "destructive",
                  });
                  if (ok) clearQuickQueue();
                }}
                className="text-[11px] text-destructive hover:underline"
              >
                Limpiar
              </button>
            )}
          </div>
          {quickQueue.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">Agrega canciones desde Himnario.</p>
          ) : (
            quickQueue.map((item) => (
              <div key={item.uuid} className="flex items-center justify-between text-xs bg-background px-2 py-1 rounded border">
                <button
                  type="button"
                  className="truncate text-left hover:text-primary flex-1"
                  onClick={() => void handleLaunchSong(item.uuid)}
                >
                  {item.title}
                </button>
                <button type="button" onClick={() => removeFromQuickQueue(item.uuid)} className="text-muted-foreground hover:text-destructive ml-1">
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Center: Active Setlist Items */}
      <section className="h-full border-r flex flex-col overflow-hidden">
        {!selected ? (
          <EmptyState
            icon={<ListMusic className="h-6 w-6" />}
            title="Sin lista de culto seleccionada"
            description="Selecciona una lista existente o crea una nueva en el panel izquierdo."
          />
        ) : (
          <>
            <div className="px-4 py-3 border-b flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-sm font-bold">{selected.name}</h2>
                <p className="text-xs text-muted-foreground">{selected.serviceDate || "Sin fecha"}</p>
              </div>
              <div className="flex items-center gap-2">
                {statusMsg && <Badge>{statusMsg}</Badge>}
                <Button size="sm" variant="outline" onClick={handleCopyWhatsapp}>
                  <Copy className="h-3.5 w-3.5" /> Copiar WhatsApp
                </Button>
                <Button size="sm" variant="outline" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Imprimir / PDF
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {selected.items.length === 0 ? (
                <EmptyState
                  icon={<ListMusic className="h-6 w-6" />}
                  title="Esta lista aún está vacía"
                  description="Agrega canciones desde el panel derecho para armar el orden del culto."
                />
              ) : (
                selected.items.map((item, idx) => (
                  <div
                    key={item.uuid}
                    className="rounded-lg border p-3 flex items-center justify-between gap-3 bg-card"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-bold text-muted-foreground w-5">{idx + 1}.</span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{item.songTitle}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {item.toneName && <Badge variant="outline">{item.toneName}</Badge>}
                          {item.transposeSemitones !== 0 && (
                            <Badge>
                              {item.transposeSemitones > 0 ? `+${item.transposeSemitones}` : item.transposeSemitones} st
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canEdit && (
                        <>
                          <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => void handleUpdateTranspose(idx, -1)}>
                            -1
                          </Button>
                          <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => void handleUpdateTranspose(idx, 1)}>
                            +1
                          </Button>
                        </>
                      )}
                      <Button size="sm" onClick={() => void handleLaunchSong(item.songUuid, item.transposeSemitones)}>
                        <Play className="h-3 w-3" /> Proyectar
                      </Button>
                      {canEdit && (
                        <Button size="icon" variant="ghost" onClick={() => void handleRemoveItem(idx)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>

      {/* Right: Song Picker to Add to Setlist */}
      <section className="h-full flex flex-col overflow-hidden bg-card/40">
        <div className="p-3 border-b shrink-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Agregar Canciones
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto divide-y">
          {allSongs.map((song) => (
            <div key={song.uuid} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="truncate">{song.title}</span>
              {canEdit && selected && (
                <Button size="sm" variant="outline" className="h-6 px-2" onClick={() => void handleAddSong(song.uuid)}>
                  <Plus className="h-3 w-3" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
