import React, { useState } from "react";
import {
  BookOpen,
  FileText,
  Heart,
  Info,
  Scale,
  Shield,
} from "lucide-react";
import { useT } from "@/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";

type LegalTab = "about" | "terms" | "privacy" | "licenses" | "credits";

interface AboutLegalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AboutLegalDialog: React.FC<AboutLegalDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useT();
  const [activeTab, setActiveTab] = useState<LegalTab>("about");

  const tabs: { id: LegalTab; label: string; icon: React.ReactNode }[] = [
    { id: "about", label: t("legal.tabAbout"), icon: <Info className="h-3.5 w-3.5" /> },
    { id: "terms", label: t("legal.tabTerms"), icon: <FileText className="h-3.5 w-3.5" /> },
    { id: "privacy", label: t("legal.tabPrivacy"), icon: <Shield className="h-3.5 w-3.5" /> },
    { id: "licenses", label: t("legal.tabLicenses"), icon: <Scale className="h-3.5 w-3.5" /> },
    { id: "credits", label: t("legal.tabCredits"), icon: <Heart className="h-3.5 w-3.5" /> },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/15 ring-1 ring-primary/25 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Himnario"
                className="h-6 w-6 rounded-sm object-contain"
              />
            </div>
            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2">
                <span>Himnario Desktop</span>
                <Badge variant="secondary" className="text-[10px] font-mono">
                  v1.0.0
                </Badge>
              </DialogTitle>
              <DialogDescription className="mt-0.5">
                {t("legal.dialogDesc")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Segmented pill tabs */}
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-muted/70 p-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable legal content */}
        <div
          data-no-scroll-fade
          className="h-[340px] overflow-y-auto rounded-xl border border-border/70 bg-muted/20 p-4 text-xs leading-relaxed space-y-3.5 text-foreground/90"
        >
          {activeTab === "about" && (
            <>
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-foreground">
                  {t("legal.aboutHeading")}
                </h3>
                <p className="text-muted-foreground">
                  {t("legal.aboutIntro")}
                </p>
              </div>

              <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-foreground">
                  {t("legal.aboutArchTitle")}
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-muted-foreground">
                  <li>{t("legal.aboutBullet1")}</li>
                  <li>{t("legal.aboutBullet2")}</li>
                  <li>{t("legal.aboutBullet3")}</li>
                  <li>{t("legal.aboutBullet4")}</li>
                </ul>
              </div>
            </>
          )}

          {activeTab === "terms" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  {t("legal.termsHeading")}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  {t("legal.termsIntro")}
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.terms1Title")}
                  </div>
                  <p>{t("legal.terms1Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.terms2Title")}
                  </div>
                  <p>{t("legal.terms2Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.terms3Title")}
                  </div>
                  <p>{t("legal.terms3Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.terms4Title")}
                  </div>
                  <p>{t("legal.terms4Body")}</p>
                </div>
              </div>
            </>
          )}

          {activeTab === "privacy" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">{t("legal.privacyHeading")}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {t("legal.privacyIntro")}
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.privacy1Title")}
                  </div>
                  <p>{t("legal.privacy1Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.privacy2Title")}
                  </div>
                  <p>{t("legal.privacy2Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.privacy3Title")}
                  </div>
                  <p>{t("legal.privacy3Body1")}</p>
                  <p className="mt-1">{t("legal.privacy3Body2")}</p>
                </div>
              </div>
            </>
          )}

          {activeTab === "licenses" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  {t("legal.licensesHeading")}
                </h3>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11.5px] space-y-1">
                <div className="font-bold text-amber-600 dark:text-amber-400">
                  {t("legal.licensesNoticeTitle")}
                </div>
                <p className="text-foreground/90">
                  {t("legal.licensesNoticeBody")}
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.licenses1Title")}
                  </div>
                  <p>{t("legal.licenses1Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.licenses2Title")}
                  </div>
                  <p>{t("legal.licenses2Body")}</p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    {t("legal.licenses3Title")}
                  </div>
                  <p>{t("legal.licenses3Body1")}</p>
                  <p className="mt-1">{t("legal.licenses3Body2")}</p>
                </div>
              </div>
            </>
          )}

          {activeTab === "credits" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">{t("legal.creditsHeading")}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {t("legal.creditsIntro")}
                </p>
              </div>

              <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <BookOpen className="h-4 w-4 text-sky-500 shrink-0" />
                  <span>{t("legal.creditsRvTitle")}</span>
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  {t("legal.creditsRvBody")}
                </p>
              </div>

              <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5 text-[11.5px] text-muted-foreground">
                <div className="font-semibold text-foreground">
                  {t("legal.creditsFontsTitle")}
                </div>
                <p>
                  {t("legal.creditsFontsIntro")}
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  <li>
                    <strong>Mea Culpa</strong> — Robert E. Leuschke (TypeSETit)
                  </li>
                  <li>
                    <strong>Montserrat</strong> — Julieta Ulanovsky, Sol Matas, Juan Pablo del
                    Peral &amp; Jacques Le Bailly
                  </li>
                  <li>
                    <strong>Plus Jakarta Sans</strong> — Gumpita Rahayu (Tokotype)
                  </li>
                  <li>
                    <strong>Lato</strong> — Łukasz Dziedzic (tyPoland)
                  </li>
                  <li>
                    <strong>Lora</strong> — Cyreal
                  </li>
                  <li>
                    <strong>Outfit</strong> — Rodrigo Fuenzalida
                  </li>
                  <li>
                    <strong>Dancing Script</strong> — Pablo Impallari (Impallari Type)
                  </li>
                  <li>
                    <strong>Changa One</strong> — Eduardo Tunni
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5 text-[11.5px] text-muted-foreground">
                <div className="font-semibold text-foreground">
                  {t("legal.creditsCommunityTitle")}
                </div>
                <p>
                  {t("legal.creditsCommunityBody")}
                </p>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.understood")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
