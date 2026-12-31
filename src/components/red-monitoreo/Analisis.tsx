import type { ReactNode } from "react";
import type { Indicador } from "@/lib/red-monitoreo-indicadores";
import type { Lectura } from "@/lib/red-monitoreo-lecturas";
import { Formula } from "@/components/red-monitoreo/Formula";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { pulirIndices } from "@/lib/red-monitoreo-formato";

function Parte({ titulo, entera = true, children }: { titulo: string; entera?: boolean; children: ReactNode }) {
  return (
    <div className={entera ? "break-inside-avoid" : undefined}>
      <dt className="flex items-center gap-1.5 break-after-avoid text-xs font-medium text-stone-500">
        <Icono de={titulo.split(" · ")[0]} className="h-3.5 w-3.5 text-cdmb-600" />
        {titulo}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

const COLUMNAS = "md:grid md:grid-cols-[13rem_9rem_1fr_1fr] md:gap-x-6 print:grid print:grid-cols-[9rem_6rem_1fr_1fr] print:gap-x-4";

function Indicadores({ filas }: { filas: Indicador[] }) {
  return (
    <div className="mt-2 border-t border-stone-200 pt-3 text-sm lg:col-span-2">
      <h3 className="flex items-center gap-1.5 break-after-avoid text-xs font-medium text-stone-500">
        <Icono de="Indicadores del resultado" className="h-3.5 w-3.5 text-cdmb-600" />
        Indicadores del resultado
      </h3>
      <div className={`hidden break-after-avoid border-b border-stone-200 py-1.5 text-xs text-stone-500 ${COLUMNAS}`} aria-hidden>
        <span>Indicador</span>
        <span>Valor</span>
        <span>Definición</span>
        <span>Interpretación del valor</span>
      </div>
      <ul className="divide-y divide-stone-100">
        {filas.map((f) => (
          <li key={f.nombre} className={`break-inside-avoid py-2 ${COLUMNAS}`}>
            <p className="font-medium text-stone-900">{f.nombre}</p>
            <p className="font-semibold tabular-nums text-cdmb-700">{f.valor}</p>
            <p className="text-stone-600">{f.mide}</p>
            <p className="text-stone-800">{f.lectura}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LISTA = "space-y-2 text-sm text-stone-800";

/** Algoritmo, fórmulas e indicadores estadísticos de un resultado. */
const Sustento = ({ lectura }: { lectura: Lectura }) => (
  <div className="grid gap-x-10 gap-y-3 lg:grid-cols-2 print:block print:space-y-2">
    <dl className={LISTA}>
      <Parte titulo={`Método · ${lectura.tarea}`}>
        <p className="font-semibold text-stone-900">{lectura.algoritmo}</p>
        <p className="text-xs text-stone-600">{lectura.metodo}</p>
      </Parte>
    </dl>
    <dl className={`${LISTA} min-w-0`}>
      <Parte titulo={lectura.formulas.length > 1 ? "Fórmulas" : "Fórmula"} entera={false}>
        <ul className="mt-1 divide-y divide-stone-200 rounded-md bg-stone-50 px-3 [print-color-adjust:exact]">
          {lectura.formulas.map((f) => (
            <li key={f.latex} className="break-inside-avoid py-1.5">
              <Formula latex={f.latex} />
              <p className="text-xs text-stone-700">{f.explica}</p>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-stone-600">{lectura.donde}</p>
      </Parte>
    </dl>
    {lectura.indicadores.length > 0 && <Indicadores filas={lectura.indicadores} />}
  </div>
);

/**
 * La conclusión, las cifras y cómo se lee la gráfica, que va al lado cuando cabe. El método, las fórmulas y los
 * indicadores estadísticos quedan plegados; impresos salen siempre.
 */
export function Analisis({ lectura, className = "", children }: { lectura: Lectura; className?: string; children?: ReactNode }) {
  const interpretacion = lectura.interpretacion
    ? { resultado: pulirIndices([lectura.interpretacion, lectura.resultado].filter(Boolean).join(" ")), significado: pulirIndices(lectura.significado), seguimiento: pulirIndices(lectura.seguimiento) }
    : null;
  return (
    <div className={`${className} ${children ? "" : "mt-4 border-t border-stone-200 pt-4"}`}>
      <div className={children || interpretacion ? "grid items-start gap-x-10 gap-y-4 lg:grid-cols-2 print:grid-cols-2 print:gap-x-6" : ""}>
        {children && <div className="min-w-0 break-inside-avoid">{children}</div>}
        {!children && interpretacion && <Interpretacion lectura={interpretacion} />}
        <div className="min-w-0">
          {children && interpretacion && <Interpretacion lectura={interpretacion} className="mb-3" />}
          <dl className={LISTA}>
            {lectura.grafica && <Parte titulo="Lectura de la gráfica">{lectura.grafica}</Parte>}
          </dl>
        </div>
      </div>
      <Plegado titulo="Sustento técnico: método, fórmulas e indicadores" className="mt-4">
        <Sustento lectura={lectura} />
      </Plegado>
    </div>
  );
}
