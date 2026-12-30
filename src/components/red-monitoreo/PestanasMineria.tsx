"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Emblema } from "@/components/red-monitoreo/Emblema";

/** La minería de datos en un solo menú y una sola fila. El análisis estadístico y la inferencia técnica se eligen dentro de «Análisis». */
const VISTAS = [
  ["/red-monitoreo/mineria", "Análisis"],
  ["/red-monitoreo/avanzado/hallazgos", "Hallazgos del mes"],
  ["/red-monitoreo/avanzado/incendios", "Incendios y calidad del aire"],
  ["/red-monitoreo/avanzado/pronostico", "Pronóstico del aire"],
  ["/red-monitoreo/avanzado/simulador", "Simulador del ICA7"],
  ["/red-monitoreo/avanzado/procesamiento", "Procesamiento"],
];

export function PestanasMineria() {
  const ruta = usePathname();
  return (
    <nav className="grid grid-cols-2 border-b border-stone-200 sm:flex sm:flex-wrap sm:justify-between print:hidden" aria-label="Minería de datos">
      {VISTAS.map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={href}
          aria-current={ruta === href ? "page" : undefined}
          className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2 py-1 text-[13px] font-medium sm:whitespace-nowrap ${ruta === href ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
        >
          <Emblema de={nombre} />
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
