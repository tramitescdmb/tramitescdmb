import { Lightbulb } from "lucide-react";
import type { Bloque, Celda } from "@/lib/red-monitoreo-detalle";
import { TarjetaTablero } from "@/components/tablero";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { iconoDe } from "@/components/red-monitoreo/iconos";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import type { Resultado } from "@/components/red-monitoreo/UnoALaVez";

function Contenido({ celda }: { celda: Celda }) {
  if (typeof celda === "string") return celda;
  const { texto, nota, fondo, tinta, barra } = celda;
  if (barra !== undefined)
    return (
      <span className="flex items-center gap-2">
        <span className="h-2.5 min-w-12 flex-1 overflow-hidden rounded-full bg-stone-100 [print-color-adjust:exact]"><span className="block h-full rounded-full [print-color-adjust:exact]" style={{ width: `${Math.max(barra * 100, barra ? 1 : 0)}%`, backgroundColor: fondo }} /></span>
        <span className="w-20 flex-none text-right font-medium text-stone-900">{texto}{nota && <span className="block text-xs font-normal text-stone-600">{nota}</span>}</span>
      </span>
    );
  if (fondo) return <span className="inline-flex min-w-24 flex-col rounded px-2 py-1 text-center font-medium [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: tinta ?? "#1c1917" }}>{texto}{nota && <span className="text-xs font-normal">{nota}</span>}</span>;
  return <><span className="text-stone-900">{texto}</span>{nota && <span className="block text-xs font-normal text-stone-600">{nota}</span>}</>;
}

/** Una tabla del análisis con su método y su lectura. */
export function TarjetaDetalle({ bloque: b, interno }: { bloque: Bloque; interno: boolean }) {
  const tabla = (
    <table className="w-full text-sm tabular-nums">
      <thead className="max-sm:sr-only border-b border-stone-200 text-left text-xs text-stone-600">
        <tr>{b.columnas.map((c, i) => <th key={c} scope="col" className={`py-2 font-medium ${i ? "px-3" : "pr-3"}`}>{c}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-stone-100 text-stone-700">
        {b.filas.map((f, k) => (
          <tr key={k} className="max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:py-3 print:break-inside-avoid">
            {f.map((c, i) => (i ? <td key={i} className="py-1.5 sm:px-3 max-sm:min-w-0 max-sm:py-0"><span className="block text-xs text-stone-600 sm:hidden" aria-hidden>{b.columnas[i]}</span><Contenido celda={c} /></td> : <th key={i} scope="row" className="py-1.5 pr-3 text-left max-sm:col-span-2 max-sm:py-0 font-medium text-stone-900"><Contenido celda={c} /></th>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <TarjetaTablero icon={iconoDe(b.icono)} titulo={b.titulo} descripcion={b.fechas} detalle={<Presentacion item={b} />}>
      <div className="mb-3 flex gap-3 rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact]">
        <Lightbulb className="mt-0.5 h-4 w-4 flex-none text-cdmb-700" aria-hidden />
        <div className="space-y-1">{b.lectura.map((t) => <p key={t}>{t}</p>)}</div>
      </div>
      {b.filas.length > 12 ? <Extenso total={`${b.filas.length} filas`}>{tabla}</Extenso> : tabla}
      {b.nota && <p className="mt-3 text-xs text-stone-600">{b.nota}</p>}
      {interno && b.tablas && <p className="mt-2 text-xs text-stone-600">Tablas y campos: {b.tablas}.</p>}
    </TarjetaTablero>
  );
}

/** Los bloques como opciones de una lista de resultados. */
export const resultadosDetalle = (bloques: Bloque[], interno: boolean): Resultado[] => bloques.map((b) => ({ nombre: b.nombre, icono: b.icono, contenido: <TarjetaDetalle bloque={b} interno={interno} /> }));
