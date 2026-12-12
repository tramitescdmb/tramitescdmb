import Link from "next/link";
import { MapPin } from "lucide-react";
import { CajaArchivo, StickerTrd } from "@/components/sgdea/CajaArchivo";
import type { ExpedienteEnLugar, FisicoEnLugar, NodoArmario } from "@/lib/archivo-fisico-datos";
import { foliosDe } from "@/lib/archivo-fisico-datos";
import { ETIQUETA_UBICACION } from "@/lib/ubicaciones-archivo";
import { ETIQUETA_SOPORTE } from "@/lib/documentos-fisicos";
import { formatearFecha } from "@/lib/fecha";
import type { SoporteFisico } from "@/generated/prisma/client";

export const codigoDeCaja = (l: { codigo: string | null; id: string }) => l.codigo || `UA-${l.id.slice(-8).toUpperCase()}`;

/** Rótulo imprimible de una caja o carpeta: se arma con lo que hay dentro (series de la TRD, fechas extremas y folios). */
export function RotuloCaja({ nodo, qr, barras, pequena = false }: { nodo: NodoArmario; qr: string; barras: string; pequena?: boolean }) {
  const { lugar, total } = nodo;
  const propios: ExpedienteEnLugar[] = nodo.expedientes;
  const fisicos: FisicoEnLugar[] = nodo.fisicos;
  return (
    <CajaArchivo
      pequena={pequena}
      rotulo={
        <div>
          <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-stone-500">Archivo · Unidad de conservación</p>
              <p className="text-2xl font-bold leading-tight text-stone-900">{ETIQUETA_UBICACION[lugar.tipo]} {lugar.nombre}</p>
              <p className="font-mono text-xs text-stone-600">{codigoDeCaja(lugar)}</p>
              <p className="mt-1 flex items-start gap-1 text-xs text-stone-600"><MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> {lugar.ruta}</p>
            </div>
            <div className="h-[18mm] w-[18mm] flex-none [&_svg]:block [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {[...total.series.entries()].map(([codigo, nombre]) => (
              <span key={codigo} className="inline-flex items-center gap-1 text-[11px] text-stone-700"><StickerTrd codigo={codigo} titulo={nombre} /> {nombre}</span>
            ))}
            {total.series.size === 0 && <span className="text-xs text-stone-500">Caja sin expedientes asignados.</span>}
          </div>
          {propios.length > 0 && (
            <table className="mt-2 w-full text-[11px]">
              <thead className="text-left text-[9px] uppercase tracking-wide text-stone-500">
                <tr><th className="pr-2">Expediente</th><th className="pr-2">Serie / subserie</th><th className="pr-2">Fechas extremas</th><th className="text-right">Folios</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {propios.map((e) => (
                  <tr key={e.id}>
                    <td className="py-1 pr-2"><Link href={`/correspondencia/expedientes/${e.id}`} className="font-mono font-semibold text-cdmb-700 hover:underline print:text-stone-900">{e.numero}</Link><br /><span className="text-stone-500">{e.asunto.slice(0, 70)}</span>{e.ubicacionDetalle ? <span className="text-stone-400"> · {e.ubicacionDetalle}</span> : null}</td>
                    <td className="py-1 pr-2">{e.serie && <StickerTrd codigo={e.serie.codigo} titulo={e.serie.nombre} />} {e.subserie && <StickerTrd codigo={e.subserie.codigo} titulo={e.subserie.nombre} />}</td>
                    <td className="py-1 pr-2 text-stone-600">{formatearFecha(e.fechaApertura)}{e.fechaCierre ? ` – ${formatearFecha(e.fechaCierre)}` : " – en trámite"}</td>
                    <td className="py-1 text-right tabular-nums">{foliosDe(e) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {fisicos.length > 0 && (
            <ul className="mt-2 space-y-0.5 border-t border-stone-100 pt-1 text-[11px] text-stone-700">
              {fisicos.map((f) => (
                <li key={f.id}>F{f.orden} · {f.titulo} <span className="text-stone-500">({ETIQUETA_SOPORTE[f.soporte as SoporteFisico]}, {f.numeroFolios} folio(s) · exp. {f.expediente.numero})</span></li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex items-end justify-between gap-3 border-t border-stone-200 pt-2 text-[11px] text-stone-600">
            <p>
              <strong className="text-stone-900">{total.expedientes}</strong> expediente(s) · <strong className="text-stone-900">{total.folios}</strong> folio(s)
              {total.desde && total.hasta && <> · {formatearFecha(total.desde)} a {formatearFecha(total.hasta)}</>}
            </p>
            <div className="h-[9mm] w-40 flex-none [&_svg]:block [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: barras }} />
          </div>
        </div>
      }
    />
  );
}
