import type { InferenciaDe } from "@/lib/red-monitoreo-inferencias";

/** Una fila por resultado: a la izquierda, la conclusión; a la derecha, el fenómeno que la explica y sus fuentes. */
export function Inferencias({ filas }: { filas: InferenciaDe[] }) {
  return (
    <ul className="divide-y divide-stone-200">
      {filas.map((f) => (
        <li key={f.titulo} className="break-inside-avoid gap-x-10 py-3 first:pt-0 last:pb-0 md:grid md:grid-cols-[2fr_3fr]">
          <div>
            <p className="text-xs font-medium text-stone-500">{f.titulo}</p>
            <p className="font-semibold text-stone-900">{f.sintesis}</p>
          </div>
          <div className="mt-1 text-sm text-stone-800 md:mt-0">
            <p>{f.texto}</p>
            {f.fuentes && <p className="mt-1 text-xs text-stone-500">Fuentes: {f.fuentes.join("; ")}.</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
