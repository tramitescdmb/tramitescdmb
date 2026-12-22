import type { ReactNode } from "react";
import Link from "next/link";
import { REDES, type Red } from "@/lib/red-monitoreo";

const TITULOS = {
  "/red-monitoreo/tablero": "Tablero",
  "/red-monitoreo": "Consulta de datos",
  "/red-monitoreo/mineria": "Minería de datos",
} as const;

export function MarcoRed({ vista, red, children }: { vista: keyof typeof TITULOS; red: Red; children: ReactNode }) {
  return (
    <div className="space-y-5 print:[zoom:0.75] print:[&_section]:break-inside-avoid">
      <h1 className="text-2xl font-semibold text-stone-900">{TITULOS[vista]}</h1>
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
