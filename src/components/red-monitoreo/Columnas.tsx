import { masAltos, numero } from "@/lib/red-monitoreo-estadistica";

export type Columna = { etiqueta: string; valor: number | null; titulo?: string; color?: string };

/** `colorAlto` es el de las columnas destacadas: en lluvia es azul (más agua). */
const ANIO = /^\d{4}$/;
/** En un eje de años, los que no tienen dato conservan su espacio: sin él, la serie se ve continua. */
export function conVacios(datos: Columna[]): Columna[] {
  if (datos.length < 2 || !datos.every((d) => ANIO.test(d.etiqueta))) return datos;
  const de = new Map(datos.map((d) => [d.etiqueta, d]));
  const anios = datos.map((d) => Number(d.etiqueta));
  const primero = Math.min(...anios);
  return Array.from({ length: Math.max(...anios) - primero + 1 }, (_, i) => de.get(String(primero + i)) ?? { etiqueta: String(primero + i), valor: null });
}

/** Dos o tres marcas del eje en números redondos. */
export function marcas(tope: number): number[] {
  const base = 10 ** Math.floor(Math.log10(tope / 2));
  const paso = [5, 2, 1].map((x) => x * base).find((x) => tope / x >= 2)!;
  return Array.from({ length: Math.min(4, Math.floor(tope / paso)) }, (_, i) => paso * (i + 1));
}

export function Columnas({ datos: crudos, unidad, limite, limite2030, destacar, colorAlto = "#ff8623", alto = 150 }: { datos: Columna[]; unidad: string; limite?: number; limite2030?: number; destacar?: boolean; colorAlto?: string; alto?: number }) {
  const datos = conVacios(crudos);
  const valores = datos.map((d) => d.valor).filter((v): v is number => v !== null);
  if (valores.length === 0) return <p className="py-8 text-center text-sm text-stone-500">Sin datos suficientes.</p>;
  const mayor = Math.max(...valores);
  const tope = Math.max(mayor, limite ?? 0, limite2030 ?? 0) * 1.05 || 1;
  const altas = destacar ? masAltos(datos.map((d) => d.valor ?? 0)) : [];
  const salto = Math.ceil(datos.length / 14);
  const largo = datos.length > 20;
  const y = (v: number) => 18 + alto - (v / tope) * alto;
  return (
    <div className="relative pl-9">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {[0, ...marcas(tope)].map((v) => (
          <span key={v} className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-1" style={{ top: y(v) }}>
            <span className="w-8 text-right text-[11px] leading-none tabular-nums text-stone-500">{numero(v)}</span>
            <span className="flex-1 border-t border-stone-200" />
          </span>
        ))}
      </div>
      {limite !== undefined && <span className="absolute left-9 right-0 z-10 border-t-2 border-[#d03b3b] [print-color-adjust:exact]" style={{ top: y(limite) }} aria-hidden />}
      {limite2030 !== undefined && <span className="absolute left-9 right-0 z-10 border-t-2 border-dashed border-[#6b21a8] [print-color-adjust:exact]" style={{ top: y(limite2030) }} aria-hidden />}
      <ul className={`relative flex ${largo ? "gap-px sm:gap-0.5" : "gap-1 sm:gap-2"}`}>
        {datos.map((d, i) => (
          <li key={d.etiqueta} className="flex min-w-0 flex-1 flex-col items-center" title={`${d.titulo ?? d.etiqueta}: ${d.valor === null ? "sin datos" : `${numero(d.valor)} ${unidad}`}`}>
            <span className="flex w-full flex-col items-center justify-end" style={{ height: alto + 18 }}>
              {i % salto === 0 && d.valor !== null && <span className="relative z-20 rounded-sm bg-white px-0.5 text-[11px] leading-[18px] whitespace-nowrap tabular-nums text-stone-700">{numero(d.valor)}</span>}
              {d.valor === null && ANIO.test(d.etiqueta) && !largo && <span className="pb-1 text-center text-[10px] leading-3 text-stone-500">sin datos</span>}
              {d.valor !== null && (
                <span
                  className="rm-crece w-full max-w-10 rounded-t [print-color-adjust:exact]"
                  style={{ height: Math.max((d.valor / tope) * alto, 2), backgroundColor: d.color ?? (altas.includes(i) ? colorAlto : "#82c9ab"), animationDelay: `${Math.min(i, 30) * 25}ms` }}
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
