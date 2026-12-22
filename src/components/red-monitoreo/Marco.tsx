import type { ReactNode } from "react";
import Link from "next/link";
import { REDES, type Red } from "@/lib/red-monitoreo";

/** Separación de las secciones y, al imprimir, escala para que quepan en hoja carta sin partirse. */
export const HOJA = "space-y-5 print:[zoom:0.75] print:[&_section]:break-inside-avoid";

const TITULOS = {
  "/red-monitoreo/tablero": "Tablero",
  "/red-monitoreo": "Consulta de datos",
  "/red-monitoreo/mineria": "Minería de datos",
} as const;

/** Título de una vista y, debajo, qué muestra en términos técnicos. */
export function TituloVista({ titulo, muestra }: { titulo: string; muestra: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-stone-900">{titulo}</h1>
      <p className="mt-1 text-sm text-stone-600">{muestra}</p>
    </div>
  );
}

export function MarcoRed({ vista, red, muestra, children }: { vista: keyof typeof TITULOS; red: Red; muestra: string; children: ReactNode }) {
  return (
    <div className={HOJA}>
      <TituloVista titulo={TITULOS[vista]} muestra={muestra} />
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
