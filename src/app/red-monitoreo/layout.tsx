import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { after } from "next/server";
import { Activity, ArrowLeft, ChartColumnBig, CircleQuestionMark, RefreshCw } from "lucide-react";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { capacidadesAyudaRed } from "@/lib/red-monitoreo-permisos";
import { AsistenteAyuda } from "@/components/AsistenteAyuda";
import { GuiaPasos } from "@/components/red-monitoreo/GuiaPasos";
import { MenuRed, SubmenuRed } from "@/components/red-monitoreo/MenuRed";
import { TablasMovil } from "@/components/red-monitoreo/TablasMovil";
import { SiglasPantalla } from "@/components/red-monitoreo/SiglasPantalla";
import { Progreso } from "@/components/red-monitoreo/Progreso";

export default async function RedMonitoreoLayout({ children }: { children: ReactNode }) {
  const [config, { puede, descarga, mineria, construye, sincroniza, publico, conSesion }] = await Promise.all([getConfiguracionSitio(), accesoRedMonitoreo()]);
  // Adelanta la consulta a la NASA para que los incendios y el pronóstico no la esperen.
  if (mineria) after(async () => void (await import("@/lib/red-monitoreo-incendios")).prepararIncendios());
  const ancho = "mx-auto w-full max-w-6xl px-4 sm:px-6";
  return (
    <div className="red-monitoreo flex flex-1 flex-col">
      <Suspense>
        <Progreso />
      </Suspense>
      <TablasMovil />
      <header className="border-b-[3px] border-cdmb-600 bg-white">
        <div className={`${ancho} flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 py-2`}>
          <Link prefetch={false} href="/red-monitoreo/municipio" className="flex min-w-0 items-center gap-2.5">
            {config.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={config.logoUrl} alt="CDMB" className="h-9 w-auto flex-none" />
            ) : (
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-md bg-cdmb-100 text-cdmb-800">
                <Activity className="h-5 w-5" aria-hidden />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate font-semibold text-stone-900">Red de monitoreo</span>
              <span className="block truncate text-[11px] text-stone-500">CDMB</span>
            </span>
          </Link>
          {puede && (
            <div className="order-last w-full">
              <MenuRed mineria={mineria} informes={descarga} />
            </div>
          )}
          <div className="flex items-center gap-4 text-sm font-medium text-cdmb-700 print:hidden">
            {puede && (
              <Suspense>
                <GuiaPasos capacidades={capacidadesAyudaRed({ descarga, mineria, construye, sincroniza })} />
              </Suspense>
            )}
            {puede && construye && (
              <Link data-seccion="Mis informes" prefetch={false} href="/red-monitoreo/mis-informes" title="Mis informes" className="inline-flex items-center gap-1.5 hover:underline">
                <ChartColumnBig className="h-4 w-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Mis informes</span>
              </Link>
            )}
            {puede && descarga && (
              <Link data-seccion="Estado de la red" prefetch={false} href="/red-monitoreo/estado" title="Estado de la red" className="inline-flex items-center gap-1.5 hover:underline">
                <Activity className="h-4 w-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Estado de la red</span>
              </Link>
            )}
            {puede && sincroniza && (
              <Link data-seccion="Sincronización" prefetch={false} href="/red-monitoreo/sincronizacion" title="Sincronización" className="inline-flex items-center gap-1.5 hover:underline">
                <RefreshCw className="h-4 w-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Sincronización</span>
              </Link>
            )}
            {conSesion && (
              <Link data-seccion="Volver al SIC" prefetch={false} href="/" className="inline-flex items-center gap-1.5 hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Volver al SIC
              </Link>
            )}
            {puede && (
              <Link data-seccion="Ayuda" prefetch={false} href="/red-monitoreo/ayuda" title="Ayuda" aria-label="Ayuda" className="hover:text-cdmb-800">
                <CircleQuestionMark className="h-6 w-6" aria-hidden />
              </Link>
            )}
          </div>
        </div>
      </header>
      {puede && !publico && (
        <p className="bg-amber-50 px-4 py-0.5 text-center text-xs text-amber-800 print:hidden" role="status">
          Consulta pública desactivada
        </p>
      )}
      <div data-guia="contenido" className={`${ancho} flex-1 py-4 print:max-w-none print:p-0`}>
        {puede ? (
          <>
            <SubmenuRed mineria={mineria} informes={descarga} />
            <SiglasPantalla>{children}</SiglasPantalla>
          </>
        ) : (
          <div className="flex min-h-[50vh] items-center justify-center text-center">
            <h1 className="text-2xl font-semibold text-stone-900">Consulta en preparación</h1>
          </div>
        )}
      </div>
      <footer className="mt-8 border-t border-stone-200 bg-white print:hidden">
        <div className={`${ancho} flex flex-col gap-1 py-5 text-xs text-stone-500 sm:flex-row sm:justify-between`}>
          <p>Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga</p>
          <p>© {new Date().getFullYear()} CDMB</p>
        </div>
      </footer>
      {/* El módulo no usa el menú del SIC: el asistente se monta aquí, solo con las guías de la red y para quien tiene sesión. */}
      {puede && conSesion && <AsistenteAyuda modulos={["RED_MONITOREO"]} capacidades={capacidadesAyudaRed({ descarga, mineria, construye, sincroniza })} />}
    </div>
  );
}
