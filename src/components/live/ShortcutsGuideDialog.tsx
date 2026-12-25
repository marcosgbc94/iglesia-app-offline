import React from "react";
import { Keyboard, Settings } from "lucide-react";
import { SHORTCUT_ACTIONS, useShortcutsStore } from "@/stores/useShortcutsStore";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ShortcutsGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenShortcutsSettings: () => void;
}

const UNIVERSAL_SHORTCUTS: { label: string; description: string; combo: string }[] = [
  {
    label: "Paleta global / Proyección relámpago",
    description: "Buscar canciones, acciones o escribir ej. «jn 3 16» y pulsar Enter",
    combo: "Mod+K",
  },
  {
    label: "Guía rápida de atajos",
    description: "Mostrar u ocultar esta ventana desde cualquier pantalla",
    combo: "F1",
  },
  {
    label: "Página anterior / siguiente",
    description: "Navegar por el historial de pantallas visitadas",
    combo: "Alt+ArrowLeft",
  },
  {
    label: "Cerrar diálogo / Salir de vista",
    description: "Cierra el modal o menú contextual abierto",
    combo: "Escape",
  },
];

export const ShortcutsGuideDialog: React.FC<ShortcutsGuideDialogProps> = ({
  open,
  onOpenChange,
  onOpenShortcutsSettings,
}) => {
  const shortcuts = useShortcutsStore((s) => s.shortcuts);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-primary" />
            <span>Guía rápida de atajos de teclado</span>
          </DialogTitle>
          <DialogDescription>
            Atajos activos para tu usuario. Puedes abrir esta guía en cualquier momento con{" "}
            <ShortcutKbd combo="F1" className="mx-0.5 align-middle" /> o{" "}
            <ShortcutKbd combo="?" className="mx-0.5 align-middle" />.
          </DialogDescription>
        </DialogHeader>

        <div
          data-no-scroll-fade
          className="max-h-[60vh] overflow-y-auto space-y-4 pr-1 pb-1 text-xs"
        >
          {/* Universal shortcuts */}
          <section className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Generales del sistema
            </div>
            <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
              {UNIVERSAL_SHORTCUTS.map((item) => (
                <div
                  key={item.label}
                  className="px-3.5 py-2 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs">{item.label}</div>
                    <div className="text-[11px] text-muted-foreground">{item.description}</div>
                  </div>
                  <ShortcutKbd combo={item.combo} className="shrink-0" />
                </div>
              ))}
            </div>
          </section>

          {/* Per-user customizable shortcuts */}
          {(["Búsqueda y Navegación", "Proyección en Vivo"] as const).map((category) => {
            const categoryActions = SHORTCUT_ACTIONS.filter((a) => a.category === category);
            return (
              <section
                key={category}
                className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {category}
                </div>
                <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                  {categoryActions.map((action) => (
                    <div
                      key={action.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs">{action.label}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {action.description}
                        </div>
                      </div>
                      <ShortcutKbd combo={shortcuts[action.id]} className="shrink-0" />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <DialogFooter className="justify-between sm:justify-between">
          <Button
            type="button"
            variant="outlinePrimary"
            size="sm"
            onClick={() => {
              onOpenChange(false);
              onOpenShortcutsSettings();
            }}
          >
            <Settings className="h-3.5 w-3.5" />
            Personalizar atajos
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
