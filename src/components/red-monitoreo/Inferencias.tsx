import { GraficaInferencia } from "@/components/red-monitoreo/GraficaInferencia";
import type { InferenciaDe } from "@/lib/red-monitoreo-inferencias";
import { Icono } from "@/components/red-monitoreo/iconos";

/** Una fila por resultado: a la izquierda, la conclusión, el fenómeno que la explica y sus fuentes; a la derecha, la gráfica que la respalda. */
export function Inferencias({ filas }: { filas: InferenciaDe[] }) {
  return (
    <ul className="divide-y divide-stone-200">
      {filas.map((f) => (
        <li key={f.titulo} className={`break-inside-avoid gap-x-10 py-4 first:pt-0 last:pb-0 ${f.grafica ? "md:grid md:grid-cols-2 print:grid print:grid-cols-2 print:gap-x-6" : ""}`}>
          <div>
            <div className="flex gap-3">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cdmb-600 text-white [print-color-adjust:exact]">
                <Icono de={f.titulo} className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-cdmb-700">{f.titulo}</p>
                <p className="text-lg font-semibold italic leading-snug text-stone-900">{f.sintesis}</p>
              </div>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">{f.texto}</p>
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
