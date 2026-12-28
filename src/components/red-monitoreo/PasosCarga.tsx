export type Paso = 1 | 2 | 3;
const PASOS: [Paso, string, string][] = [
  [1, "Dónde sobra carga", "Lo que lleva y lo que admite cada punto"],
  [2, "Dónde entra", "Recorrido de cada corriente"],
  [3, "Qué trámites hay cerca", "Con resolución, alrededor de los puntos"],
];

/** Los tres pasos de la carga contaminante. Se ve uno a la vez. */
export function PasosCarga({ paso, alCambiar, conTramites }: { paso: Paso; alCambiar: (p: Paso) => void; conTramites: boolean }) {
  return (
    <div id="pasos" role="group" aria-label="Análisis de la carga contaminante" className="grid scroll-mt-4 gap-2 sm:auto-cols-fr sm:grid-flow-col print:hidden">
      {PASOS.filter(([p]) => p < 3 || conTramites).map(([p, titulo, detalle]) => (
        <button key={p} type="button" aria-pressed={p === paso} onClick={() => alCambiar(p)} className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left ${p === paso ? "border-cdmb-300 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white text-stone-800 hover:bg-stone-50"}`}>
          <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-semibold ${p === paso ? "bg-white text-cdmb-950" : "bg-stone-100 text-stone-800"}`}>{p}</span>
          <span>
            <span className="block text-sm font-semibold">{titulo}</span>
            <span className="block text-xs">{detalle}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
