"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icono } from "@/components/red-monitoreo/iconos";

const MINERIA = "/red-monitoreo/mineria";

/** La minería de datos en un solo menú y una sola fila, sin grupos. */
const VISTAS = [
  [MINERIA, "Análisis estadístico"],
  [`${MINERIA}?vista=inferencia`, "Inferencia técnica"],
  ["/red-monitoreo/avanzado/hallazgos", "Hallazgos del mes"],
  ["/red-monitoreo/avanzado/incendios", "Incendios y calidad del aire"],
  ["/red-monitoreo/avanzado/pronostico", "Pronóstico del aire"],
  ["/red-monitoreo/avanzado/simulador", "Simulador del ICA7"],
  ["/red-monitoreo/avanzado/procesamiento", "Procesamiento"],
];

export function PestanasMineria() {
  const ruta = usePathname();
  const consulta = useSearchParams();
  const inferencia = consulta.get("vista") === "inferencia";

  /** Entre las dos vistas por parámetro se conserva lo consultado. */
  const destino = (href: string) => {
    if (ruta !== MINERIA || !href.startsWith(MINERIA)) return href;
    const q = new URLSearchParams(consulta);
    if (href.includes("?vista=")) q.set("vista", "inferencia");
    else q.delete("vista");
    return q.size ? `${MINERIA}?${q}` : MINERIA;
  };
  const activa = (href: string) => (href.startsWith(MINERIA) ? ruta === MINERIA && href.includes("?vista=") === inferencia : ruta === href);

  return (
    <nav className="grid grid-cols-2 border-b border-stone-200 sm:flex sm:flex-wrap sm:justify-between print:hidden" aria-label="Minería de datos">
      {VISTAS.map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={destino(href)}
          aria-current={activa(href) ? "page" : undefined}
          className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-1.5 py-2.5 text-[13px] font-medium sm:whitespace-nowrap ${activa(href) ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
        >
          <Icono de={nombre} />
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
