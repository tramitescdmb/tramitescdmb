import type { ReactNode } from "react";
import Link from "next/link";
import { REDES, type Red } from "@/lib/red-monitoreo";
import { catalogoRed, ultimosDatos } from "@/lib/red-monitoreo-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";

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

/** Una vista por red: el cuadro de cada una dice hasta qué fecha tiene datos. */
export async function MarcoRed({ vista, red, muestra, children }: { vista: keyof typeof TITULOS; red: Red; muestra: string; children: ReactNode }) {
  const ultimos = new Map(ultimosDatos((await catalogoRed()).series).map((u) => [u.red, u]));
  return (
    <div className={HOJA}>
      <TituloVista titulo={TITULOS[vista]} muestra={muestra} />
      <nav className="grid gap-2 sm:grid-cols-3 sm:gap-3 print:hidden" aria-label="Redes">
        {(Object.keys(REDES) as Red[]).map((r) => {
          const u = ultimos.get(r);
          return (
            <Link
              key={r}
              prefetch={false}
              href={`${vista}?red=${r}`}
              aria-current={r === red ? "page" : undefined}
              className={`rounded-md border bg-white px-4 py-3 ${r === red ? "border-cdmb-600 ring-1 ring-cdmb-600" : "border-stone-200 hover:border-stone-400"}`}
            >
              <span className={`block text-sm font-semibold ${r === red ? "text-cdmb-700" : "text-stone-900"}`}>{REDES[r].nombre}</span>
              <span className="mt-0.5 block text-xs text-stone-600">
                {u ? `Último dato: ${fechaTexto(u.fecha)}` : "Sin datos"}
                {u?.parametro && `, ${u.parametro.replace(/^Material particulado /, "")}`}
              </span>
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
