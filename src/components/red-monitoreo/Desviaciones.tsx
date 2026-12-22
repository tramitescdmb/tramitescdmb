import { MESES, type Desviacion } from "@/lib/red-monitoreo-estadistica";

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });

export function Desviaciones({ datos, unidad }: { datos: Desviacion[]; unidad: string }) {
  const mayor = Math.max(...datos.map((d) => Math.abs(d.cambio)), 0.01);
  return (
    <ul className="space-y-1.5">
      {datos.map((d) => {
        const sube = d.cambio > 0;
        const ancho = `${(Math.abs(d.cambio) / mayor) * 100}%`;
        return (
          <li
            key={`${d.anio}-${d.mes}`}
            className="flex items-center gap-2 text-xs"
            title={`${MESES[d.mes]} de ${d.anio}: ${numero(d.valor)} ${unidad}; promedio histórico: ${numero(d.historico)} ${unidad}`}
          >
            <span className="w-16 flex-none text-stone-700">
              {MESES[d.mes].slice(0, 3)} {d.anio}
            </span>
            <span className="flex h-4 flex-1 justify-end">{!sube && <span className="h-full rounded-l bg-[#2a78d6] [print-color-adjust:exact]" style={{ width: ancho }} />}</span>
            <span className="h-5 w-px flex-none bg-stone-400" aria-hidden />
            <span className="flex h-4 flex-1">{sube && <span className="h-full rounded-r bg-[#ff8623] [print-color-adjust:exact]" style={{ width: ancho }} />}</span>
            <span className="w-28 flex-none text-right tabular-nums text-stone-700">
              {numero(d.valor)} <span className="text-stone-500">({`${sube ? "+" : "−"}${Math.round(Math.abs(d.cambio) * 100)} %`})</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
