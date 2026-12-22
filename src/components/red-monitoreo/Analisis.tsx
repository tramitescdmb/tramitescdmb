import type { Lectura } from "@/lib/red-monitoreo-lecturas";
import { Formula } from "@/components/red-monitoreo/Formula";

export function Analisis({ lectura, className = "mt-4" }: { lectura: Lectura; className?: string }) {
  return (
    <dl className={`${className} space-y-2 border-t border-stone-200 pt-3 text-sm text-stone-800`}>
      <div>
        <dt className="text-xs font-medium text-stone-500">Algoritmo · {lectura.tarea}</dt>
        <dd className="font-semibold text-stone-900">{lectura.algoritmo}</dd>
        <dd className="text-xs text-stone-600">{lectura.metodo}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-stone-500">Fórmula</dt>
        <dd className="mt-1 rounded-md bg-stone-50 px-3 py-1 [print-color-adjust:exact]">
          {lectura.formulas.map((f) => (
            <Formula key={f} latex={f} />
          ))}
        </dd>
        <dd className="mt-1 text-xs text-stone-600">{lectura.donde}</dd>
      </div>
      {lectura.ejemplo && (
        <div>
          <dt className="text-xs font-medium text-stone-500">Ejemplo con el último dato</dt>
          <dd className="text-xs text-stone-600">{lectura.ejemplo.texto}</dd>
          <dd>
            <Formula latex={lectura.ejemplo.formula} />
          </dd>
        </div>
      )}
      {lectura.resultado && (
        <div>
          <dt className="text-xs font-medium text-stone-500">Resultado</dt>
          <dd>{lectura.resultado}</dd>
        </div>
      )}
      {lectura.interpretacion && (
        <div>
          <dt className="text-xs font-medium text-stone-500">Interpretación</dt>
          <dd>{lectura.interpretacion}</dd>
        </div>
      )}
    </dl>
  );
}
