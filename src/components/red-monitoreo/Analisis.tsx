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

/** Primero qué muestra la gráfica y qué significa; después, el algoritmo, cada fórmula explicada y el cálculo con los datos de la pantalla. */
export function Analisis({ lectura, className = "mt-4" }: { lectura: Lectura; className?: string }) {
  return (
    <dl className={`${className} space-y-2 border-t border-stone-200 pt-3 text-sm text-stone-800`}>
      <Parte titulo="Lectura de la gráfica">{lectura.grafica}</Parte>
      {lectura.resultado && <Parte titulo="Resultado">{lectura.resultado}</Parte>}
      {lectura.interpretacion && <Parte titulo="Interpretación">{lectura.interpretacion}</Parte>}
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
  );
}
