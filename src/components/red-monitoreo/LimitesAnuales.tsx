import type { Parametro } from "@/lib/red-monitoreo";

/** Leyenda de las líneas de límite anual que dibuja Columnas. */
export function LimitesAnuales({ parametro: p }: { parametro: Parametro }) {
  if (p.limiteAnual === undefined) return null;
  return (
    <ul className="mt-3 space-y-1 text-xs text-stone-600">
      <li className="flex items-center gap-2">
        <span className="w-6 flex-none border-t-2 border-[#d03b3b] [print-color-adjust:exact]" aria-hidden />
        Nivel máximo permisible anual (Resolución 2254 de 2017, artículo 2): {p.limiteAnual} {p.unidad}
      </li>
      {p.limiteAnual2030 !== undefined && (
        <li className="flex items-center gap-2">
          <span className="w-6 flex-none border-t-2 border-dashed border-[#6b21a8] [print-color-adjust:exact]" aria-hidden />
          Límite anual futuro, obligatorio a partir del 1 de enero de 2030 (artículo 3): {p.limiteAnual2030} {p.unidad}
        </li>
      )}
    </ul>
  );
}
