import { ChevronDown } from "lucide-react";
import { GraficaInferencia } from "@/components/red-monitoreo/GraficaInferencia";
import type { InferenciaDe } from "@/lib/red-monitoreo-inferencias";
import { Icono } from "@/components/red-monitoreo/iconos";

/** La cifra y su unidad quedan en el mismo renglón. */
const unida = (t: string) => t.replace(/(\d) (?=%|µg|mg|mm|°C)/g, "$1\u00a0");

function Parte({ titulo, children }: { titulo: string; children: string }) {
  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-cdmb-700">
        <Icono de={titulo} className="h-3.5 w-3.5" />
        {titulo}
      </h4>
      <p className="mt-0.5 text-sm leading-relaxed text-stone-700">{unida(children)}</p>
    </div>
  );
}

/** Pruebas estadísticas, alcance de los datos y fuentes de una conclusión. */
const Sustento = ({ f }: { f: InferenciaDe }) => (
  <div className="space-y-2 text-xs leading-relaxed text-stone-600">
    {f.pruebas && f.pruebas.length > 0 && (
      <dl className="space-y-0.5">
        {f.pruebas.map((x) => (
          <div key={x.nombre} className="flex justify-between gap-4">
            <dt>{x.nombre}</dt>
            <dd className="text-right font-medium tabular-nums text-stone-800">{unida(x.valor)}</dd>
          </div>
        ))}
      </dl>
    )}
    <p>{unida(f.alcance)}</p>
    {f.fuentes && <p>Fuentes: {f.fuentes.join("; ")}.</p>}
  </div>
);

/** Franja con las cifras que sustentan una conclusión. */
export const Cifras = ({ cifras }: { cifras: { nombre: string; valor: string }[] }) => (
  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-stone-200 bg-stone-200 sm:flex print:flex">
    {cifras.map((x) => (
      <div key={x.nombre} className="flex-1 bg-stone-50 px-3 py-2 last:odd:col-span-2 [print-color-adjust:exact]">
        <dt className="text-xs leading-tight text-stone-500">{x.nombre}</dt>
        <dd className="mt-0.5 text-sm font-semibold leading-snug tabular-nums text-stone-900">{unida(x.valor)}</dd>
      </div>
    ))}
  </dl>
);

/**
 * Una fila por resultado: la conclusión, las cifras que la sustentan y la explicación junto a la gráfica. Las pruebas
 * estadísticas, el alcance y las fuentes quedan plegados; impresos salen siempre. `enTarjeta` omite el título, que ya lo
 * tiene la tarjeta.
 */
export function Inferencias({ filas, enTarjeta = false }: { filas: InferenciaDe[]; enTarjeta?: boolean }) {
  return (
    <ul className="divide-y divide-stone-200">
      {filas.map((f) => (
        <li key={f.titulo} className="break-inside-avoid space-y-4 py-6 first:pt-0 last:pb-0 print:space-y-2 print:py-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-cdmb-600 text-white [print-color-adjust:exact]">
              <Icono de={f.titulo} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              {!enTarjeta && <h3 className="text-xs font-medium text-cdmb-700">{f.titulo}</h3>}
              <p className={`text-lg font-semibold italic leading-snug text-stone-900 ${enTarjeta ? "pt-1.5" : ""}`}>{unida(f.sintesis)}</p>
            </div>
          </div>
          {f.cifras.length > 0 && <Cifras cifras={f.cifras} />}
          <div className={f.grafica ? "gap-x-10 md:grid md:grid-cols-2 print:grid print:grid-cols-2 print:gap-x-6" : ""}>
            <div className={f.grafica ? "space-y-3" : "space-y-3 md:grid md:grid-cols-2 md:gap-x-10 md:space-y-0"}>
              <Parte titulo="Explicación">{f.texto}</Parte>
              <details className="group self-start rounded-md border border-stone-200 print:hidden">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                  <Icono de="Sustento técnico" className="h-3.5 w-3.5" />
                  Sustento técnico
                  <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="border-t border-stone-200 px-3 py-2.5">
                  <Sustento f={f} />
                </div>
              </details>
              <div className="hidden print:block">
                <Sustento f={f} />
              </div>
            </div>
            {f.grafica && (
              <div className="mt-3 md:mt-0 print:mt-0">
                <GraficaInferencia grafica={f.grafica} />
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
