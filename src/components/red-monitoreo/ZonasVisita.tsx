"use client";

import Link from "next/link";
import { ChevronDown, MapPinned, Navigation } from "lucide-react";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { CLASES, contar, RADIOS, textoDistancia, type Permisos, type Radio } from "@/lib/red-monitoreo-cruce";
import { plural } from "@/lib/red-monitoreo-formato";
import { interpretarZona, lugaresDeZona, RADIO_ZONA, tramitesDeZona, veredasDeZona, type Zona } from "@/lib/red-monitoreo-zonas";
import { TarjetaTablero } from "@/components/tablero";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const MAX_FILAS = 20;
type Props = { lugar: string; zonas: Zona[]; datos: Permisos | null; radio: { km: Radio; cambiar: (km: Radio) => void }; /** Acerca el mapa al punto. */ alVer: (id: string) => void };

/** A dónde ir primero: cada zona es una salida, con sus puntos, sus veredas y los expedientes que conviene llevar. */
export function ZonasVisita({ lugar, zonas, datos, radio: { km, cambiar }, alVer }: Props) {
  if (!zonas.length)
    return (
      <TarjetaTablero icon={MapPinned} titulo={`Zonas por visitar en ${lugar}`}>
        <p className="text-sm text-stone-700">En estas fechas ningún punto evaluado de {lugar} lleva más carga de la que admite. No hay zonas que priorizar por carga contaminante.</p>
      </TarjetaTablero>
    );
  return (
    <TarjetaTablero icon={MapPinned} titulo={`Zonas por visitar en ${lugar}, en orden de prioridad`} descripcion={plural(zonas.length, "zona donde sobra carga contaminante", "zonas donde sobra carga contaminante")} className="print:break-inside-auto!">
      <Presentacion
        item={{
          algoritmo: `Agrupación por proximidad: ${RADIO_ZONA} km alrededor del punto con mayor exceso`,
          mide: `Puntos que llevan más DBO5 de la que admiten${datos ? " y trámites con resolución a la distancia elegida de cualquiera de ellos" : ""}. Las zonas van de mayor a menor exceso.`,
          objetivo: "Reunir en una misma salida los puntos y los expedientes cercanos, para aprovechar mejor las visitas de control.",
        }}
      />
      {datos && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-700 print:hidden">
          Trámites a
          <div role="group" aria-label="Distancia a los puntos" className="flex gap-0.5 rounded-md border border-stone-200 p-0.5">
            {RADIOS.map((r) => <button key={r} type="button" aria-pressed={r === km} onClick={() => cambiar(r)} className={`rounded px-3 py-1.5 text-[13px] font-medium ${r === km ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>{r} km</button>)}
          </div>
          o menos de un punto
        </div>
      )}
      <ol className="mt-4 space-y-4">
        {zonas.map((z) => {
          const [mayor] = z.puntos;
          const tramites = datos && tramitesDeZona(z, datos.permisos, km);
          const { municipios, corrientes } = lugaresDeZona(z);
          const veredas = veredasDeZona(z, tramites ?? []);
          return (
            <li key={mayor.id} className="overflow-hidden rounded-md border border-stone-200 print:break-inside-avoid">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-3">
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cdmb-200 text-base font-semibold text-cdmb-950 [print-color-adjust:exact]">{z.n}</span>
                  <div>
                    <h3 className="font-semibold text-stone-900">Zona {z.n}: {municipios.join(", ") || "sin municipio"}</h3>
                    <p className="text-xs text-stone-600">{corrientes.join(", ")}</p>
                    {veredas.length > 0 && <p className="mt-1 max-w-xl text-xs text-stone-700"><strong className="font-semibold">Veredas:</strong> {veredas.join(", ")}</p>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-semibold leading-tight tabular-nums text-stone-900">{kilos(mayor.exceso)} kg/día</p>
                  <p className="text-xs text-stone-600">sobran en {mayor.codigo}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3 text-xs">
                {z.puntos.map((p) => (
                  <button key={p.id} type="button" onClick={() => alVer(p.id)} title={`Ver ${p.codigo} en el mapa`} className="rounded border border-stone-300 px-2 py-1 tabular-nums text-stone-800 hover:bg-stone-50">
                    <strong>{p.codigo}</strong> +{kilos(p.exceso)}
                  </button>
                ))}
                {tramites && contar(tramites).map((x) => (
                  <span key={x.clase} className="flex items-center gap-1.5 px-1 py-1 tabular-nums text-stone-800">
                    <span className="h-2.5 w-2.5 rounded-full [print-color-adjust:exact]" style={{ backgroundColor: CLASES[x.clase].color }} aria-hidden />
                    <strong>{x.n}</strong> {x.n === 1 ? CLASES[x.clase].uno : CLASES[x.clase].varios}
                  </span>
                ))}
                <a href={`https://www.google.com/maps/search/?api=1&query=${mayor.lat},${mayor.lon}`} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 rounded border border-stone-300 px-2 py-1 font-medium text-cdmb-700 hover:bg-stone-50 print:hidden">
                  <Navigation className="h-3.5 w-3.5" aria-hidden />
                  Cómo llegar
                </a>
              </div>
              <Interpretacion frases={[interpretarZona(z, tramites, km)]} className="border-t border-stone-200" />
              {tramites && tramites.length > 0 && (
                <details className="group border-t border-stone-200">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                    Expedientes para revisar en la salida
                    <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="overflow-x-auto px-4 pb-3">
                    <table className="w-full text-xs">
                      <thead className="border-b border-stone-200 text-left text-stone-600">
                        <tr>{["Trámite", "Tipo", "Vereda", "Fecha", "Estado", "Distancia"].map((t) => <th key={t} scope="col" className="py-1.5 pr-3 font-medium">{t}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-stone-700">
                        {tramites.slice(0, MAX_FILAS).map((x) => (
                          <tr key={x.clave}>
                            <th scope="row" className="whitespace-nowrap py-1.5 pr-3 text-left font-medium"><Link prefetch={false} href={x.enlace} className="text-cdmb-700 hover:underline">{x.numero}</Link></th>
                            <td className="pr-3"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[x.clase].color }} aria-hidden />{x.tipo}</span></td>
                            <td className="pr-3">{x.vereda ?? "Casco urbano o sin vereda"}</td>
                            <td className="whitespace-nowrap pr-3">{x.fecha ?? "Sin fecha"}</td>
                            <td className="pr-3">{x.estado ?? "Sin dato"}</td>
                            <td className="whitespace-nowrap tabular-nums">{textoDistancia(x.metros)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {tramites.length > MAX_FILAS && <p className="mt-2 text-xs text-stone-600">Primeros {MAX_FILAS} de {tramites.length}: vertimientos y, luego, los más cercanos a un punto.</p>}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs leading-relaxed text-stone-600">
        Los excesos no se suman, porque la carga de arriba pasa también por los puntos de abajo. {datos && "La cercanía no prueba que un trámite aporte la carga. "}Se listan las veredas de los puntos y de los vertimientos (DANE). Las distancias son en línea recta, no por carretera.
      </p>
    </TarjetaTablero>
  );
}
