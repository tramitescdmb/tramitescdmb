import type { Lectura } from "@/lib/red-monitoreo-lecturas";

export function Analisis({ lectura, className = "mt-4" }: { lectura: Lectura; className?: string }) {
  return (
    <dl className={`${className} space-y-2 border-t border-stone-200 pt-3 text-sm text-stone-800`}>
      <div>
        <dt className="text-xs font-medium text-stone-500">Algoritmo</dt>
        <dd className="font-semibold text-stone-900">{lectura.algoritmo}</dd>
        <dd className="text-xs text-stone-600">{lectura.metodo}</dd>
      </div>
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
