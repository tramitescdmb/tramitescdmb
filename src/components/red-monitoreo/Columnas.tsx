import { masAltos, numero } from "@/lib/red-monitoreo-estadistica";

export type Columna = { etiqueta: string; valor: number | null; titulo?: string; color?: string };

/** `colorAlto` es el de las columnas destacadas: en lluvia es azul (más agua). */
export function Columnas({ datos, unidad, limite, limite2030, destacar, colorAlto = "#ff8623", alto = 150 }: { datos: Columna[]; unidad: string; limite?: number; limite2030?: number; destacar?: boolean; colorAlto?: string; alto?: number }) {
  const valores = datos.map((d) => d.valor).filter((v): v is number => v !== null);
  if (valores.length === 0) return <p className="py-8 text-center text-sm text-stone-500">Sin datos suficientes.</p>;
  const mayor = Math.max(...valores);
  const tope = Math.max(mayor, limite ?? 0, limite2030 ?? 0) * 1.05 || 1;
  const altas = destacar ? masAltos(datos.map((d) => d.valor ?? 0)) : [];
  const salto = Math.ceil(datos.length / 14);
  return (
    <div className="relative">
      {limite !== undefined && <span className="absolute inset-x-0 z-10 border-t-2 border-[#d03b3b] [print-color-adjust:exact]" style={{ top: 18 + alto - (limite / tope) * alto }} aria-hidden />}
      {limite2030 !== undefined && <span className="absolute inset-x-0 z-10 border-t-2 border-dashed border-[#6b21a8] [print-color-adjust:exact]" style={{ top: 18 + alto - (limite2030 / tope) * alto }} aria-hidden />}
      <ul className="flex gap-1 sm:gap-2">
        {datos.map((d, i) => (
          <li key={d.etiqueta} className="flex min-w-0 flex-1 flex-col items-center" title={`${d.titulo ?? d.etiqueta}: ${d.valor === null ? "sin datos" : `${numero(d.valor)} ${unidad}`}`}>
            <span className="flex w-full flex-col items-center justify-end" style={{ height: alto + 18 }}>
              {i % salto === 0 && d.valor !== null && <span className="relative z-20 bg-white/80 text-[11px] leading-[18px] whitespace-nowrap tabular-nums text-stone-700">{numero(d.valor)}</span>}
              {d.valor !== null && (
                <span
                  className="rm-crece w-full max-w-10 rounded-t [print-color-adjust:exact]"
                  style={{ height: Math.max((d.valor / tope) * alto, 2), backgroundColor: d.color ?? (altas.includes(i) ? colorAlto : "#038f67"), animationDelay: `${Math.min(i, 30) * 25}ms` }}
                />
              )}
            </span>
            <span className="min-h-5 pt-1 text-center text-[11px] leading-4 text-stone-600 sm:text-xs">{i % salto === 0 ? d.etiqueta : ""}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
