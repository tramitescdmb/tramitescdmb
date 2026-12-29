import type { Item } from "@/lib/red-monitoreo-items";
import { pulirIndices } from "@/lib/red-monitoreo-formato";
import { Icono } from "@/components/red-monitoreo/iconos";

/** Con qué se calcula un resultado, qué mide y qué busca demostrar. Va antes de la gráfica. */
export function Presentacion({ item }: { item: Pick<Item, "algoritmo"> & Partial<Pick<Item, "mide" | "objetivo">> }) {
  const filas = [
    ["Algoritmo", item.algoritmo],
    ["Medición", item.mide],
    ["Objetivo", item.objetivo],
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <dl className={`grid gap-x-6 gap-y-2 text-[13px] leading-snug text-stone-700 ${filas.length === 3 ? "md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(0,1fr)] print:grid-cols-3" : ""}`}>
      {filas.map(([rotulo, texto]) => (
        <div key={rotulo} className="border-l-2 border-cdmb-300 pl-3 [print-color-adjust:exact]">
          <dt className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-cdmb-700">
            <Icono de={rotulo} className="h-3.5 w-3.5 flex-none" />
            {rotulo}
          </dt>
          <dd className={rotulo === "Algoritmo" ? "font-semibold text-stone-900" : ""}>{pulirIndices(texto)}</dd>
        </div>
      ))}
    </dl>
  );
}
