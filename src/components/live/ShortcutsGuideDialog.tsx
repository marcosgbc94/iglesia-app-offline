import React from "react";
import { Keyboard, Settings } from "lucide-react";
import { useT } from "@/i18n";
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

export const ShortcutsGuideDialog: React.FC<ShortcutsGuideDialogProps> = ({
  open,
  onOpenChange,
  onOpenShortcutsSettings,
}) => {
  const { t } = useT();
  const shortcuts = useShortcutsStore((s) => s.shortcuts);

  const universalShortcuts = [
    {
      id: "palette",
      label: t("shortcutsGuide.univPaletteLabel"),
      description: t("shortcutsGuide.univPaletteDesc"),
      combo: "Mod+K",
    },
    {
      id: "guide",
      label: t("shortcutsGuide.univGuideLabel"),
      description: t("shortcutsGuide.univGuideDesc"),
      combo: "F1",
    },
    {
      id: "history",
      label: t("shortcutsGuide.univHistoryLabel"),
      description: t("shortcutsGuide.univHistoryDesc"),
      combo: "Alt+ArrowLeft",
    },
    {
      id: "escape",
      label: t("shortcutsGuide.univEscapeLabel"),
      description: t("shortcutsGuide.univEscapeDesc"),
      combo: "Escape",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-primary" />
            <span>{t("shortcutsGuide.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("shortcutsGuide.descBeforeF1")}
            <ShortcutKbd combo="F1" className="mx-0.5 align-middle" />
            {t("shortcutsGuide.descBetween")}
            <ShortcutKbd combo="?" className="mx-0.5 align-middle" />
            {t("shortcutsGuide.descAfter")}
          </DialogDescription>
        </DialogHeader>

        <div
          data-no-scroll-fade
          className="max-h-[60vh] overflow-y-auto space-y-4 pr-1 pb-1 text-xs"
        >
          {/* Universal shortcuts */}
          <section className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("shortcutsGuide.generalSection")}
            </div>
            <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
              {universalShortcuts.map((item) => (
                <div
                  key={item.id}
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
          {(["navigation", "live"] as const).map((category) => {
            const categoryActions = SHORTCUT_ACTIONS.filter((a) => a.category === category);
            const categoryLabel =
              category === "navigation"
                ? t("shortcuts.catNavigation")
                : t("shortcuts.catLive");
            return (
              <section
                key={category}
                className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {categoryLabel}
                </div>
                <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                  {categoryActions.map((action) => (
                    <div
                      key={action.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs">{t(action.labelKey)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {t(action.descriptionKey)}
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
            {t("shortcutsGuide.customize")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
