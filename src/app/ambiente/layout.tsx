import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./ambiente.css";
import { MenuAmbiente } from "@/components/ambiente/MenuAmbiente";
import { NOMBRE_AMBIENTE, RUTA_AMBIENTE } from "@/lib/ambiente";
import { accesoAmbiente } from "@/lib/ambiente-datos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { pqrsdPublicoVisible } from "@/lib/pqrsd-publico";

export const metadata: Metadata = {
  title: { default: `${NOMBRE_AMBIENTE} — CDMB`, template: `%s — ${NOMBRE_AMBIENTE} CDMB` },
  description: "El aire, el agua, el clima y la naturaleza de los 13 municipios de la CDMB.",
};

export default async function AmbienteLayout({ children }: { children: ReactNode }) {
  const [config, { puede, vistaPrevia }, conPqrsd] = await Promise.all([getConfiguracionSitio(), accesoAmbiente(), pqrsdPublicoVisible()]);
  const ancho = "mx-auto w-full max-w-6xl px-4 sm:px-6";
  return (
    <div className="flex flex-1 flex-col bg-[#f7faf8]">
      <header className="border-b-[3px] border-cdmb-600 bg-white">
        <div className={`${ancho} flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2.5`}>
          <Link prefetch={false} href={RUTA_AMBIENTE} className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {config.logoUrl && <img src={config.logoUrl} alt="CDMB" className="h-10 w-auto flex-none" />}
            <span className="text-lg font-semibold text-stone-900">{NOMBRE_AMBIENTE}</span>
          </Link>
          {puede && <MenuAmbiente />}
        </div>
      </header>
      {vistaPrevia && (
        <p className="bg-amber-50 px-4 py-1 text-center text-sm text-amber-800" role="status">
          Vista previa: solo la ve el administrador. La ciudadanía ve «Sitio en preparación».
        </p>
      )}
      <div className="flex-1">
        {puede ? (
          children
        ) : (
          <div className="flex min-h-[50vh] items-center justify-center text-center">
            <h1 className="text-2xl font-semibold text-stone-900">Sitio en preparación</h1>
          </div>
        )}
      </div>
      <footer className="mt-8 border-t border-stone-200 bg-white">
        <div className={`${ancho} flex flex-col gap-2 py-5 text-sm text-stone-500 sm:flex-row sm:justify-between`}>
          <p>Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga</p>
          {conPqrsd && (
            <Link prefetch={false} href="/pqrsd" className="font-medium text-cdmb-700 hover:underline">
              ¿Necesita más información? Escríbanos por PQRSD
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
