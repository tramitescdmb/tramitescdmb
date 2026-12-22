import { GraficaInferencia } from "@/components/red-monitoreo/GraficaInferencia";
import type { InferenciaDe } from "@/lib/red-monitoreo-inferencias";

/** Una fila por resultado: a la izquierda, la conclusión, el fenómeno que la explica y sus fuentes; a la derecha, la gráfica que la respalda. */
export function Inferencias({ filas }: { filas: InferenciaDe[] }) {
  return (
    <ul className="divide-y divide-stone-200">
      {filas.map((f) => (
        <li key={f.titulo} className={`break-inside-avoid gap-x-10 py-4 first:pt-0 last:pb-0 ${f.grafica ? "md:grid md:grid-cols-2 print:grid print:grid-cols-2 print:gap-x-6" : ""}`}>
          <div>
            <p className="text-xs font-medium text-stone-500">{f.titulo}</p>
            <p className="font-semibold text-stone-900">{f.sintesis}</p>
            <p className="mt-1 text-sm text-stone-800">{f.texto}</p>
            {f.fuentes && <p className="mt-1 text-xs text-stone-500">Fuentes: {f.fuentes.join("; ")}.</p>}
          </div>
          {f.grafica && (
            <div className="mt-3 md:mt-0 print:mt-0">
              <GraficaInferencia grafica={f.grafica} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
