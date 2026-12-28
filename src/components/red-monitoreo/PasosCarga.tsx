import { DESCRIPCION_PASO } from "@/lib/red-monitoreo-secciones";

export type Paso = 1 | 2 | 3 | 4;
const PASOS: [Paso, string, string][] = [
  [1, "Exceso de carga", "Lo que lleva y lo que admite cada punto"],
  [2, "Tramo donde aumenta", "Recorrido de cada corriente"],
  [3, "Trámites cercanos", "Con resolución, alrededor de los puntos"],
  [4, "Escenario de reducción", "Puntos que cumplirían con una meta"],
];

/** Los pasos de la carga contaminante. Se ve uno a la vez. */
export function PasosCarga({ paso, alCambiar, conTramites }: { paso: Paso; alCambiar: (p: Paso) => void; conTramites: boolean }) {
  return (
    <div id="pasos" className="scroll-mt-4 space-y-2">
    <div role="group" aria-label="Análisis de la carga contaminante" className="grid gap-2 sm:auto-cols-fr sm:grid-flow-col print:hidden">
      {PASOS.filter(([p]) => p !== 3 || conTramites).map(([p, titulo, detalle], i) => (
        <button key={p} type="button" aria-pressed={p === paso} onClick={() => alCambiar(p)} className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left ${p === paso ? "border-cdmb-300 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white text-stone-800 hover:bg-stone-50"}`}>
          <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-semibold ${p === paso ? "bg-white text-cdmb-950" : "bg-stone-100 text-stone-800"}`}>{i + 1}</span>
          <span>
            <span className="block text-sm font-semibold">{titulo}</span>
            <span className="block text-xs">{detalle}</span>
          </span>
        </button>
      ))}
    </div>
    <p className="rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact]">{DESCRIPCION_PASO[paso]}</p>
    </div>
  );
}
