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
    <dl className="grid gap-x-3 text-[13px] leading-relaxed text-stone-700 sm:grid-cols-[7rem_1fr] sm:gap-y-1.5 print:grid-cols-[6rem_1fr]">
      {filas.map(([rotulo, texto]) => (
        <div key={rotulo} className="contents">
          <dt className="mt-1.5 flex items-center gap-1.5 self-start text-xs font-semibold leading-relaxed text-cdmb-700 sm:mt-0 sm:py-0.5">
            <Icono de={rotulo} className="h-3.5 w-3.5 flex-none" />
            {rotulo}
          </dt>
          <dd className={rotulo === "Algoritmo" ? "w-fit rounded bg-cdmb-50 px-2 py-0.5 font-semibold text-stone-900 [print-color-adjust:exact]" : ""}>{pulirIndices(texto)}</dd>
        </div>
      ))}
    </dl>
  );
}
