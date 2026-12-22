"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useAnchosColumna } from "@/lib/usar-anchos-columna";
import { ManijaRedimension } from "@/components/ManijaRedimension";
import { urlVitalPublico } from "@/lib/vital-links";

const ENCABEZADOS = ["#", "ID VITAL", "Trámite", "Solicitante", "Identificación", "Radicación", "Actividad", "Docs.", "Gestión"];
const ANCHOS_DEFECTO = [36, 170, 170, 130, 120, 120, 120, 56, 120];

export type FilaVital = {
  id: string;
  numero: number;
  idVital: string;
  tramite: string;
  solicitante: string | null;
  identificacion: string | null;
  radicacion: string;
  /** La fecha es la de ingreso al SIC porque VITAL no entregó la de radicación. */
  radicacionEsIngreso?: boolean;
  actividad: string | null;
  docs: number;
  /** Cuántos de `docs` siguen en VITAL sin traer al NAS. */
  docsEnVital?: number;
  gestion?: "NUEVA" | "CONVERTIDA" | "DESCARTADA" | null;
  expediente?: { id: string; numero: string } | null;
};

export function TablaVital({ filas, sinResultadosTexto }: { filas: FilaVital[]; sinResultadosTexto: string }) {
  const { anchos, cambiarAncho, restablecer } = useAnchosColumna("vital-solicitudes-v3", ANCHOS_DEFECTO);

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
      <tbody className="divide-y divide-stone-100">
        {filas.length === 0 ? (
          <tr>
            <td colSpan={ENCABEZADOS.length} className="px-2.5 py-10 text-center text-stone-400">
              {sinResultadosTexto}
            </td>
          </tr>
        ) : (
          filas.map((f) => (
            <tr key={f.id} className="hover:bg-stone-50">
              <td className="truncate px-2.5 py-2 text-stone-400">{f.numero}</td>
              <td className="truncate px-2.5 py-2">
                <span className="inline-flex items-center gap-1">
                  <Link prefetch={false} href={`/vital/${f.id}`} className="text-xs font-medium text-cdmb-700 hover:underline" title={f.idVital}>
                    {f.idVital}
                  </Link>
                  <a
                    href={urlVitalPublico(f.idVital)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-stone-300 hover:text-stone-600"
                    title="Abrir en el buscador público de VITAL (minambiente.gov.co)"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </span>
              </td>
              <td className="truncate px-2.5 py-2 text-stone-600" title={f.tramite}>
                {f.tramite}
              </td>
              <td className="truncate px-2.5 py-2 text-stone-700" title={f.solicitante ?? undefined}>
                {f.solicitante ?? "—"}
              </td>
              <td className="truncate px-2.5 py-2 text-stone-500">{f.identificacion ?? "—"}</td>
              <td
                className="truncate px-2.5 py-2 text-stone-500"
                title={f.radicacionEsIngreso ? "VITAL no entregó la fecha de radicación; se muestra la fecha de ingreso al SIC." : undefined}
              >
                {f.radicacion}
                {f.radicacionEsIngreso && <span className="block text-[11px] leading-tight text-stone-400">Ingreso al SIC</span>}
              </td>
              <td className="truncate px-2.5 py-2 text-stone-600" title={f.actividad ?? undefined}>
                {f.actividad ?? "—"}
              </td>
              <td
                className={`truncate px-2.5 py-2 text-center ${f.docsEnVital ? "font-medium text-amber-700" : "text-stone-500"}`}
                title={f.docsEnVital ? `${f.docs} anexos; ${f.docsEnVital} aún en VITAL (se traen al abrir la solicitud)` : undefined}
              >
                {f.docs || "—"}
                {f.docsEnVital ? "*" : ""}
              </td>
              <td className="truncate px-2.5 py-2 text-xs">
                {f.expediente ? (
                  <Link prefetch={false} href={`/expedientes/${f.expediente.id}`} className="font-medium text-emerald-700 hover:underline" title="Convertida en trámite">
                    {f.expediente.numero}
                  </Link>
                ) : f.gestion === "NUEVA" ? (
                  <span className="rounded-sm bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">Nueva</span>
                ) : f.gestion === "DESCARTADA" ? (
                  <span className="text-stone-400">No convertida</span>
                ) : (
                  <span className="text-stone-300">—</span>
                )}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
