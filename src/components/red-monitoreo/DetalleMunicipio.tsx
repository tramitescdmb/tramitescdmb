import { Lightbulb, TriangleAlert } from "lucide-react";
import type { Bloque, Celda } from "@/lib/red-monitoreo-detalle";
import { TarjetaTablero } from "@/components/tablero";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { iconoDe } from "@/components/red-monitoreo/iconos";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { TresPartes } from "@/components/red-monitoreo/TresPartes";
import type { Resultado } from "@/components/red-monitoreo/UnoALaVez";

function Contenido({ celda }: { celda: Celda }) {
  if (typeof celda === "string") return celda;
  const { texto, nota, fondo, tinta, barra, alerta } = celda;
  if (barra !== undefined)
    return (
      <span className="flex items-center gap-2">
        <span className={`h-2.5 min-w-12 flex-1 overflow-hidden rounded-full [print-color-adjust:exact] ${alerta ? "bg-red-500" : "bg-stone-100"}`}><span className="block h-full rounded-full [print-color-adjust:exact]" style={{ width: `${Math.max(barra * 100, barra ? 1 : 0)}%`, backgroundColor: fondo }} /></span>
        <span className={`w-20 flex-none text-right font-medium ${alerta ? "text-red-700" : "text-stone-900"}`}>{alerta && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-label="No cumple" />}{texto}{nota && <span className={`block text-xs font-normal ${alerta ? "text-red-700" : "text-stone-600"}`}>{nota}</span>}</span>
      </span>
    );
  if (fondo) return <span className="inline-flex min-w-24 flex-col rounded px-2 py-1 text-center font-medium [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: tinta ?? "#1c1917" }}>{texto}{nota && <span className="text-xs font-normal">{nota}</span>}</span>;
  return <><span className={alerta ? "font-semibold text-red-700" : "text-stone-900"}>{texto}</span>{nota && <span className="block text-xs font-normal text-stone-600">{nota}</span>}</>;
}

/** Una tabla del análisis con su método y su lectura. */
export function TarjetaDetalle({ bloque: b }: { bloque: Bloque }) {
  if (!b.filas.length)
    return (
      <TarjetaTablero icon={iconoDe(b.icono)} titulo={b.titulo}>
        <TresPartes de={b.lectura} className="text-sm leading-relaxed text-stone-700" />
      </TarjetaTablero>
    );
  const tabla = (
    <table className="w-full text-sm tabular-nums">
      <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
        <tr>{b.columnas.map((c, i) => <th key={c} scope="col" className={`py-2 font-medium ${i ? "px-3" : "pr-3"}`}>{c}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-stone-100 text-stone-700">
        {b.filas.map((f, k) => (
          <tr key={k} className="print:break-inside-avoid">
            {f.map((c, i) => (i ? <td key={i} className="px-3 py-1.5"><Contenido celda={c} /></td> : <th key={i} scope="row" className="py-1.5 pr-3 text-left font-medium text-stone-900"><Contenido celda={c} /></th>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <TarjetaTablero icon={iconoDe(b.icono)} titulo={b.titulo} descripcion={b.fechas} detalle={<Presentacion item={b} />}>
      <div className="mb-3 flex gap-3 rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact]">
        <Lightbulb className="mt-0.5 h-4 w-4 flex-none text-cdmb-700" aria-hidden />
        <TresPartes de={b.lectura} />
      </div>
      {b.clave && (
        <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-stone-700">
          {b.clave.map((c) => <li key={c.nombre} className="flex items-center gap-2"><span className="h-3 w-5 flex-none rounded-sm border border-stone-300 [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />{c.nombre}</li>)}
        </ul>
      )}
      {b.filas.length > 12 ? <Extenso total={`${b.filas.length} filas`}>{tabla}</Extenso> : tabla}
      {b.nota && <p className="mt-3 text-xs text-stone-600">{b.nota}</p>}
    </TarjetaTablero>
  );
}

/** Los bloques como opciones de una lista de resultados. */
export const resultadosDetalle = (bloques: Bloque[]): Resultado[] => bloques.map((b) => ({ nombre: b.nombre, icono: b.icono, contenido: <TarjetaDetalle bloque={b} /> }));
