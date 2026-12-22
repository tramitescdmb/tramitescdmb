import type { ReactNode } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";
import { REDES, type Red } from "@/lib/red-monitoreo";

const VISTAS = [
  { ruta: "/red-monitoreo/tablero", nombre: "Tablero" },
  { ruta: "/red-monitoreo", nombre: "Consulta de datos" },
  { ruta: "/red-monitoreo/mineria", nombre: "Minería de datos" },
] as const;

export type Vista = (typeof VISTAS)[number]["ruta"];

export function EnPreparacion() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <h1 className="text-2xl font-semibold text-stone-900">Consulta en preparación</h1>
      <p className="mt-2 text-sm text-stone-600">Los datos de la red de monitoreo de la CDMB estarán disponibles aquí próximamente.</p>
    </div>
  );
}

/** Encabezado común de las tres vistas: conserva la red elegida al cambiar de vista. */
export function MarcoRed({ vista, red, abierto, esAdmin, children }: { vista: Vista; red: Red; abierto: boolean; esAdmin: boolean; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-stone-900">
            <Activity className="h-6 w-6 text-cdmb-600" aria-hidden />
            Red de monitoreo
          </h1>
          <p className="mt-1 text-sm text-stone-600">Calidad del aire, corrientes hídricas e hidrometeorología de la jurisdicción de la CDMB.</p>
        </div>
        {esAdmin && (
          <Link prefetch={false} href="/" className="text-sm font-medium text-cdmb-700 hover:underline print:hidden">
            Volver al SIC
          </Link>
        )}
      </header>

      {!abierto && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 print:hidden" role="status">
          Vista previa: la consulta pública está apagada en Administración → Módulos.
        </p>
      )}

      <nav className="flex flex-wrap gap-2 print:hidden" aria-label="Vistas">
        {VISTAS.map((v) => (
          <Link
            key={v.ruta}
            prefetch={false}
            href={`${v.ruta}?red=${red}`}
            aria-current={v.ruta === vista ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${v.ruta === vista ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"}`}
          >
            {v.nombre}
          </Link>
        ))}
      </nav>

      <nav className="flex flex-wrap gap-1 border-b border-stone-200 print:hidden" aria-label="Redes">
        {(Object.keys(REDES) as Red[]).map((r) => (
          <Link
            key={r}
            prefetch={false}
            href={`${vista}?red=${r}`}
            aria-current={r === red ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${r === red ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
          >
            {REDES[r].nombre}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
