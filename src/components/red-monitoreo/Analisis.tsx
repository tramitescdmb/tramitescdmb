import type { ReactNode } from "react";
import type { Lectura } from "@/lib/red-monitoreo-lecturas";
import { Formula } from "@/components/red-monitoreo/Formula";

function Parte({ titulo, entera = true, children }: { titulo: string; entera?: boolean; children: ReactNode }) {
  return (
    <div className={entera ? "break-inside-avoid" : undefined}>
      <dt className="break-after-avoid text-xs font-medium text-stone-500">{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const LISTA = "space-y-2 text-sm text-stone-800";

/**
 * Primero qué muestra la gráfica y qué significa; al lado, el algoritmo, cada fórmula explicada y el cálculo con los
 * datos de la pantalla. La gráfica va dentro, sobre la lectura, salvo cuando necesita todo el ancho.
 */
export function Analisis({ lectura, className = "", children }: { lectura: Lectura; className?: string; children?: ReactNode }) {
  return (
    <div className={`${className} grid gap-x-10 gap-y-2 lg:grid-cols-2 print:block print:space-y-2 ${children ? "" : "mt-4 border-t border-stone-200 pt-3"}`}>
      <div className="min-w-0">
        {children && <div className="mb-4 break-inside-avoid break-after-avoid border-b border-stone-200 pb-4">{children}</div>}
        <dl className={LISTA}>
          <Parte titulo="Lectura de la gráfica">{lectura.grafica}</Parte>
          {lectura.resultado && <Parte titulo="Resultado">{lectura.resultado}</Parte>}
          {lectura.interpretacion && <Parte titulo="Interpretación">{lectura.interpretacion}</Parte>}
        </dl>
      </div>
      <dl className={`${LISTA} min-w-0`}>
        <Parte titulo={`Algoritmo · ${lectura.tarea}`}>
          <p className="font-semibold text-stone-900">{lectura.algoritmo}</p>
          <p className="text-xs text-stone-600">{lectura.metodo}</p>
        </Parte>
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
        {lectura.ejemplo && (
          <Parte titulo="Cálculo con estos datos">
            <p className="text-xs text-stone-600">{lectura.ejemplo.texto}</p>
            <Formula latex={lectura.ejemplo.formula} />
          </Parte>
        )}
      </dl>
    </div>
  );
}
