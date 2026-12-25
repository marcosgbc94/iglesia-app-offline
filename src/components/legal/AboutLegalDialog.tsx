import React, { useState } from "react";
import {
  BookOpen,
  FileText,
  Heart,
  Info,
  Scale,
  Shield,
} from "lucide-react";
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

const TABS: { id: LegalTab; label: string; icon: React.ReactNode }[] = [
  { id: "about", label: "Acerca de", icon: <Info className="h-3.5 w-3.5" /> },
  { id: "terms", label: "Términos", icon: <FileText className="h-3.5 w-3.5" /> },
  { id: "privacy", label: "Privacidad", icon: <Shield className="h-3.5 w-3.5" /> },
  { id: "licenses", label: "Licencias", icon: <Scale className="h-3.5 w-3.5" /> },
  { id: "credits", label: "Agradecimientos", icon: <Heart className="h-3.5 w-3.5" /> },
];

export const AboutLegalDialog: React.FC<AboutLegalDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>("about");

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
                Información del proyecto, marco legal, privacidad y agradecimientos.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Segmented pill tabs */}
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-muted/70 p-1">
          {TABS.map((tab) => {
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
                  Proyecto sin fines de lucro
                </h3>
                <p className="text-muted-foreground">
                  <strong>Himnario Desktop</strong> es una aplicación de escritorio{" "}
                  <strong>100% offline y sin fines de lucro</strong>, diseñada para apoyar a
                  iglesias, ministerios de alabanza y equipos audiovisuales en la proyección de
                  canciones, lecturas bíblicas, alertas y listas de culto sin depender de conexión
                  a internet ni suscripciones comerciales.
                </p>
              </div>

              <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-foreground">
                  Arquitectura y propósito
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-muted-foreground">
                  <li>
                    Base de datos local <strong>SQLite (WAL + FTS5)</strong> almacenada
                    íntegramente en el equipo de la iglesia.
                  </li>
                  <li>
                    Proyección multipantalla con <strong>Visor Externo</strong>,{" "}
                    <strong>Retorno de Escenario</strong> (con mensajes privados de cabina) y{" "}
                    <strong>Alertas / Multimedia / PDF</strong>.
                  </li>
                  <li>
                    <strong>Respaldos automáticos rotativos</strong>, control remoto LAN por código
                    QR e importación por lote desde OpenLyrics, Holyrics, ChordPro y texto plano.
                  </li>
                  <li>
                    Distribución gratuita, sin publicidad, sin ventas integradas ni fines
                    comerciales de ningún tipo.
                  </li>
                </ul>
              </div>
            </>
          )}

          {activeTab === "terms" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  Términos y Condiciones de Uso
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Al instalar, ejecutar o utilizar Himnario Desktop, aceptas íntegramente las
                  siguientes condiciones:
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    1. Naturaleza gratuita y sin fines de lucro
                  </div>
                  <p>
                    Esta herramienta se ofrece de manera gratuita y sin fines de lucro. Queda
                    prohibida su comercialización, reventa o distribución con fines lucrativos como
                    si fuera un producto comercial propio.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    2. Entrega "TAL CUAL" (AS IS) y exclusión de garantías
                  </div>
                  <p>
                    El software se proporciona <strong>"TAL CUAL"</strong>, sin garantías de
                    ningún tipo, expresas ni implícitas, incluyendo garantías de idoneidad para un
                    propósito particular, continuidad ininterrumpida o ausencia total de defectos.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    3. Limitación de responsabilidad
                  </div>
                  <p>
                    En ningún caso los desarrolladores o colaboradores serán responsables por
                    daños directos, indirectos, incidentales o consecuentes derivados del uso o la
                    imposibilidad de uso del programa, incluyendo pérdida de datos o interrupciones
                    durante reuniones. Se recomienda realizar copias de seguridad periódicas desde{" "}
                    <em>Configuración → Respaldos y Migración</em>.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    4. Responsabilidad exclusiva sobre el contenido
                  </div>
                  <p>
                    La persona, ministerio o congregación que opera el software es el único
                    responsable legal de todo el material que ingrese, importe, almacene, proyecte
                    o reproduzca mediante la aplicación (letras, traducciones bíblicas, audios,
                    videos, imágenes y enlaces externos).
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === "privacy" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">Política de Privacidad</h3>
                <p className="text-[11px] text-muted-foreground">
                  Himnario Desktop ha sido construido bajo el principio de{" "}
                  <strong>privacidad por diseño y funcionamiento offline-first</strong>.
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    1. Almacenamiento 100% local
                  </div>
                  <p>
                    Todos los datos —incluyendo usuarios locales, contraseñas protegidas con hash
                    Argon2, canciones, listas de culto, estadísticas de uso, registros (.log) y
                    archivos multimedia— permanecen exclusivamente en el dispositivo donde se
                    ejecuta la aplicación.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    2. Cero telemetría y cero recolección de datos
                  </div>
                  <p>
                    La aplicación <strong>no recopila, transmite ni comparte</strong> datos
                    personales, métricas de uso, direcciones IP ni contenido de la iglesia hacia
                    servidores externos o terceros.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    3. Red local (Control Remoto LAN) y servicios externos opcionales
                  </div>
                  <p>
                    Si decides activar el servidor de Control Remoto, este opera únicamente dentro
                    de tu red local (Wi-Fi / LAN). Las <strong>APIs de búsqueda de letras web</strong>{" "}
                    (como LRCLIB u otras fuentes configuradas por el Administrador) se consultan{" "}
                    <strong>únicamente bajo demanda</strong> al realizar una búsqueda manual, sin
                    enviar datos de la iglesia ni telemetría; pueden desactivarse o eliminarse en
                    cualquier momento en <em>Configuración → APIs de Letras Web</em>. Si vinculas
                    una URL externa (como YouTube), su reproducción queda sujeta a las políticas de
                    dicho servicio.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === "licenses" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  Licencias y Propiedad Intelectual
                </h3>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11.5px] space-y-1">
                <div className="font-bold text-amber-600 dark:text-amber-400">
                  Aviso legal importante sobre licencias
                </div>
                <p className="text-foreground/90">
                  Este proyecto <strong>no posee ni incluye ninguna licencia</strong> de derechos
                  de autor musicales, de proyección ni de distribución bíblica comercial.{" "}
                  <strong>
                    Quien utiliza el sistema es el único y exclusivo responsable
                  </strong>{" "}
                  de gestionar, adquirir y mantener vigentes todas las licencias requeridas por la
                  ley de su país.
                </p>
              </div>

              <div className="space-y-2.5 text-[11.5px] text-muted-foreground">
                <div>
                  <div className="font-semibold text-foreground">
                    1. Letras, música y sociedades de gestión (CCLI, SCD, SGAE, etc.)
                  </div>
                  <p>
                    La proyección pública o impresión de canciones protegidas por derechos de autor
                    puede requerir licencias vigentes (como <strong>CCLI</strong> o la entidad de
                    gestión colectiva correspondiente a tu país). El software ofrece campos
                    opcionales de créditos, exportación de reportes CCLI e importación desde
                    archivos o APIs web como apoyo administrativo, pero el cumplimiento legal de
                    cada obra recae enteramente en la iglesia o usuario operador.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    2. Traducciones bíblicas licenciadas vs. Dominio Público
                  </div>
                  <p>
                    La aplicación solo incluye textos bíblicos de <strong>Dominio Público</strong>{" "}
                    (Reina-Valera 1909). Si el usuario importa traducciones protegidas por derechos
                    de autor (como RVR1960, NVI, NTV, LBLA u otras), declara contar con la
                    autorización o licencia correspondiente y asume toda responsabilidad por su
                    uso y eventual eliminación.
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    3. Librerías y tipografías de código abierto
                  </div>
                  <p>
                    Construido sobre proyectos open-source bajo sus respectivas licencias MIT /
                    Apache-2.0: Tauri, Rust, SQLite (FTS5), Argon2, reqwest, React, TypeScript,
                    Tailwind CSS, Radix UI, Zustand, PDF.js (Mozilla) y Lucide Icons. Las
                    tipografías de proyección integradas offline (Montserrat, Plus Jakarta Sans,
                    Lato, Lora, Outfit, Dancing Script, Changa One y Mea Culpa) se distribuyen bajo
                    la licencia libre <strong>SIL Open Font License (OFL) 1.1</strong>, que permite
                    su uso gratuito, personal, eclesiástico y comercial manteniendo los avisos de
                    autoría.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === "credits" && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">Agradecimientos</h3>
                <p className="text-[11px] text-muted-foreground">
                  Este proyecto es posible gracias a la generosidad de quienes han compartido
                  recursos libres y conocimiento para el bien común.
                </p>
              </div>

              <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <BookOpen className="h-4 w-4 text-sky-500 shrink-0" />
                  <span>Santa Biblia Reina-Valera 1909 (RV1909) — Dominio Público</span>
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Nuestro más profundo agradecimiento a todos los traductores, preservadores y
                  proyectos de digitalización abierta que han mantenido accesible el texto de la{" "}
                  <strong>Reina-Valera 1909</strong>. Al encontrarse en{" "}
                  <strong>Dominio Público</strong>, permite que iglesias y creyentes de habla
                  hispana puedan leer, estudiar y proyectar las Escrituras libremente y sin
                  restricciones económicas.
                </p>
              </div>

              <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5 text-[11.5px] text-muted-foreground">
                <div className="font-semibold text-foreground">
                  Tipografías libres (SIL Open Font License 1.1)
                </div>
                <p>
                  Agradecemos a los diseñadores y fundiciones que publicaron sus tipografías de
                  forma libre bajo <strong>SIL OFL 1.1</strong> (vía Google Fonts / Fontsource):
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  <li>
                    <strong>Mea Culpa</strong> — Robert E. Leuschke (TypeSETit)
                  </li>
                  <li>
                    <strong>Montserrat</strong> — Julieta Ulanovsky, Sol Matas, Juan Pablo del
                    Peral y Jacques Le Bailly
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
                  Comunidad Open Source y servidores de iglesia
                </div>
                <p>
                  Gracias a las comunidades de <strong>Tauri, Rust, SQLite, React, Radix UI</strong>{" "}
                  y <strong>Lucide</strong> por crear herramientas abiertas de altísima calidad, y
                  a cada operador de proyección, músico y servidor que dedica su tiempo para servir
                  con excelencia en su congregación.
                </p>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Entendido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
