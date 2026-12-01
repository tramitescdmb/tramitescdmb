"use client";

import Link from "next/link";
import { Footprints } from "lucide-react";
import { useAnchosColumna } from "@/lib/usar-anchos-columna";
import { ManijaRedimension } from "@/components/ManijaRedimension";

const ENCABEZADOS = ["#", "Solicitud", "Resolución", "Fecha", "Tipo", "Municipio", "Estado", "NIT/Cédula"];
const ANCHOS_DEFECTO = [36, 110, 100, 150, 150, 110, 110, 110];

export type FilaSinca = {
  nroSolicitud: number;
  numero: number;
  expediente: string | null;
  numeroResolucion: string | null;
  fecha: string;
  tipoNombre: string | null;
  tipoCodigo: string | null;
  municipio: string | null;
  estado: string | null;
  nit: string | null;
  /** La última visita en SINCA tiene coordenadas. */
  conVisita?: boolean;
};

export function TablaSincaSolicitudes({ filas, sinResultadosTexto }: { filas: FilaSinca[]; sinResultadosTexto: string }) {
  const { anchos, cambiarAncho, restablecer } = useAnchosColumna("sinca-solicitudes", ANCHOS_DEFECTO);

  return (
    <table className="tabla-listado w-full table-fixed text-sm">
      <thead className="bg-stone-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        <tr>
          {ENCABEZADOS.map((titulo, i) => (
            <th key={titulo} className="relative px-2.5 py-2" style={{ width: anchos[i] }}>
              <span className="block truncate" title={titulo}>{titulo}</span>
              <ManijaRedimension anchoActual={anchos[i]} onCambiar={(a) => cambiarAncho(i, a)} onRestablecer={() => restablecer(i)} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-graphite-100">
        {filas.length === 0 ? (
          <tr>
            <td colSpan={ENCABEZADOS.length} className="px-2.5 py-10 text-center text-graphite-400">
              {sinResultadosTexto}
            </td>
          </tr>
        ) : (
          filas.map((f) => (
            <tr key={f.nroSolicitud} className="transition-colors hover:bg-graphite-50/60">
              <td className="truncate px-2.5 py-2 text-graphite-400">{f.numero}</td>
              <td className="truncate px-2.5 py-2">
                <Link prefetch={false} href={`/historico/solicitudes/${f.nroSolicitud}`} className="font-medium text-cdmb-700 hover:underline">
                  {f.nroSolicitud}
                </Link>
                {f.conVisita && (
                  <span title="Con coordenadas de visita" className="ml-1 inline-flex align-middle text-cdmb-600">
                    <Footprints className="h-3.5 w-3.5" aria-label="Con coordenadas de visita" />
                  </span>
                )}
                {f.expediente && <span className="block truncate text-xs text-graphite-400">Exp. {f.expediente}</span>}
              </td>
              <td className="truncate px-2.5 py-2 text-graphite-700">{f.numeroResolucion ?? "—"}</td>
              <td className="truncate px-2.5 py-2 text-graphite-600">{f.fecha}</td>
              <td className="truncate px-2.5 py-2 text-graphite-600" title={f.tipoNombre ?? undefined}>
                {f.tipoNombre ?? "—"}
                {f.tipoCodigo && <span className="ml-1 text-xs text-graphite-400">({f.tipoCodigo})</span>}
              </td>
              <td className="truncate px-2.5 py-2 text-graphite-600">{f.municipio ?? "—"}</td>
              <td className="truncate px-2.5 py-2">
                <span className="rounded-sm bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">{f.estado ?? "—"}</span>
              </td>
              <td className="truncate px-2.5 py-2">
                {f.nit ? (
                  <Link prefetch={false} href={`/historico/nits/${f.nit}`} className="text-cdmb-700 hover:underline">
                    {f.nit}
                  </Link>
                ) : (
                  <span className="text-graphite-400">—</span>
                )}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
