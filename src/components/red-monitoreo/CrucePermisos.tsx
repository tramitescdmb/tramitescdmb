"use client";

import { plural } from "@/lib/red-monitoreo-formato";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Stamp } from "lucide-react";
import { balance, kilos } from "@/lib/red-monitoreo-cargas-texto";
import { cercanos, CLASES, contar, interpretarCruce, ORDEN, porExceso, RADIOS, textoDistancia, type Clase, type Permisos, type PuntoCruce, type Radio, type Cercano } from "@/lib/red-monitoreo-cruce";
import { TarjetaTablero } from "@/components/tablero";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const MAX_PUNTOS = 5;
const MAX_FILAS = 25;

type Props = {
  lugar: string;
  puntos: PuntoCruce[];
  datos: Permisos;
  /** La distancia, cuando la comparte con el mapa. */
  radio?: { km: Radio; cambiar: (km: Radio) => void };
  /** `puntos` trae solo el que se tocó en el mapa. */
  unico?: boolean;
};

/** Los trámites resueltos alrededor de cada punto con carga: primero, donde sobra. */
export function CrucePermisos({ lugar, puntos, datos, radio, unico = false }: Props) {
  const [propio, setPropio] = useState<Radio>(2);
  const [km, setKm] = radio ? [radio.km, radio.cambiar] : [propio, setPropio];
  const [clase, setClase] = useState<Clase | null>(null);
  const sobran = puntos.filter((p) => p.admite !== null && p.kg > p.admite);
  const orden = { sobran: sobran.length, lista: porExceso(sobran.length ? sobran : puntos).slice(0, MAX_PUNTOS) };
  const filas = orden.lista.map((p) => ({ p, cerca: cercanos(p, datos.permisos, km) }));
  if (!puntos.length) return null;
  /** Una línea por punto: qué hacer donde sobra carga; donde no, qué hay cerca. */
  const resumen = (p: PuntoCruce, cerca: Cercano[]) => { const r = interpretarCruce(p, cerca, km, false); return p.admite !== null && p.kg > p.admite ? r.seguimiento : r.resultado; };
  const boton = (activo: boolean) => `rounded px-3 py-1.5 text-[13px] font-medium ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`;
  return (
    <TarjetaTablero icon={Stamp} titulo={`Trámites ambientales con resolución cerca ${unico ? "del punto" : "de los puntos de"} ${lugar}`} descripcion={unico ? undefined : orden.sobran ? `${orden.lista.length < orden.sobran ? `Los ${orden.lista.length} puntos con mayor exceso de carga, de ${orden.sobran}` : "Puntos que superan su carga máxima"}` : "Ningún punto supera su carga máxima: se muestran los puntos con menos margen"} className="print:break-inside-auto!">
      <Presentacion
        item={{
          algoritmo: "Cruce por proximidad: distancia en línea recta entre el punto de monitoreo y cada trámite",
          mide: "Concesiones de aguas, vertimientos, ocupaciones de cauce y demás trámites ambientales con resolución de fondo a la distancia elegida de cada punto.",
          objetivo: "Priorizar los expedientes por revisar donde hay exceso de carga e identificar las captaciones cercanas.",
        }}
      />
      <div className="mt-4 flex flex-wrap gap-3 print:hidden">
        <div role="group" aria-label="Distancia al punto" className="flex gap-0.5 rounded-md border border-stone-200 p-0.5">
          {RADIOS.map((r) => <button key={r} type="button" aria-pressed={r === km} onClick={() => setKm(r)} className={boton(r === km)}>{r} km</button>)}
        </div>
        <div role="group" aria-label="Tipo de trámite" className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 p-0.5">
          <button type="button" aria-pressed={!clase} onClick={() => setClase(null)} className={boton(!clase)}>Todos</button>
          {ORDEN.map((c) => (
            <button key={c} type="button" aria-pressed={c === clase} onClick={() => setClase(c)} className={`flex items-center gap-1.5 ${boton(c === clase)}`}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CLASES[c].color }} aria-hidden />
              {CLASES[c].nombre}
            </button>
          ))}
        </div>
      </div>
      {!unico && (
        <Interpretacion
          sobre={`trámites a ${km} km o menos`}
          className="mt-4 rounded-md"
          lectura={{
            resultado: `${orden.sobran ? `${plural(orden.sobran, "punto supera", "puntos superan")} su carga máxima. ` : ""}Se revisan los trámites con resolución a ${km} km o menos de ${plural(filas.length, "punto", "puntos")}.`,
            significado: orden.sobran
              ? "Por lo anterior, los vertimientos tienen prioridad, porque son las descargas autorizadas al agua; una concesión autoriza captar agua, no descargarla."
              : "Por lo anterior, los trámites cercanos son una referencia: una concesión autoriza captar agua, no descargarla.",
            seguimiento: orden.sobran
              ? "En consecuencia, se verifica en cada vertimiento que cumpla lo autorizado y que esté aguas arriba del punto. La cercanía no demuestra que el trámite aporte la carga."
              : "En consecuencia, no se requiere una revisión prioritaria de expedientes.",
          }}
        />
      )}
      <ol className="mt-4 space-y-3">
        {filas.map(({ p, cerca }) => {
          const vistos = clase ? cerca.filter((x) => x.clase === clase) : cerca;
          return (
            <li key={p.codigo} className="overflow-hidden rounded-md border border-stone-200 print:break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
                <div>
                  <p className="font-semibold text-stone-900">{p.codigo}</p>
                  <p className="text-xs text-stone-600">{p.lugar}</p>
                </div>
                <p className="text-sm tabular-nums text-stone-700">
                  Carga medida: {p.menorQue && "menos de "}{kilos(p.kg)} kg/día{p.admite !== null && `, máximo ${kilos(p.admite)}`}. <strong className="text-stone-900">{balance(p)}</strong>
                </p>
                <ul className="flex flex-wrap gap-1.5">
                  {contar(cerca).map((x) => (
                    <li key={x.clase} className="flex items-center gap-1.5 rounded border border-stone-200 px-2 py-1 text-xs tabular-nums text-stone-800">
                      <span className="h-2.5 w-2.5 rounded-full [print-color-adjust:exact]" style={{ backgroundColor: CLASES[x.clase].color }} aria-hidden />
                      <strong>{x.n}</strong> {x.n === 1 ? CLASES[x.clase].uno : CLASES[x.clase].varios}
                    </li>
                  ))}
                </ul>
              </div>
              {!unico && vistos.length === 0 && <p className="border-t border-stone-200 bg-cdmb-50 px-4 py-2 text-sm text-stone-800 [print-color-adjust:exact]">{resumen(p, cerca)}</p>}
              {vistos.length > 0 && (
                <details open={unico} className="group border-t border-stone-200">
                  <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                    {!unico && <span className="min-w-0 flex-1 text-sm font-normal text-stone-800">{resumen(p, cerca)}</span>}
                    <span className="flex flex-none items-center gap-1.5">Ver {vistos.length === 1 ? "el trámite" : `los ${vistos.length} trámites`}{clase && ` de ${CLASES[clase].nombre.toLowerCase()}`}
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden /></span>
                  </summary>
                  <div className="overflow-x-auto px-4 pb-3">
                    <table className="w-full text-xs">
                      <thead className="border-b border-stone-200 text-left text-stone-600">
                        <tr>{["Trámite", "Tipo", "Fecha", "Estado", "Distancia al punto de monitoreo"].map((t) => <th key={t} scope="col" className="py-1.5 pr-3 font-medium">{t}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-stone-700">
                        {vistos.slice(0, MAX_FILAS).map((x) => (
                          <tr key={x.clave}>
                            <th scope="row" className="whitespace-nowrap py-1.5 pr-3 text-left font-medium"><Link prefetch={false} href={x.enlace} className="text-cdmb-700 hover:underline">{x.numero}</Link></th>
                            <td className="pr-3"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[x.clase].color }} aria-hidden />{x.tipo}</span></td>
                            <td className="whitespace-nowrap pr-3">{x.fecha ?? "Sin fecha"}</td>
                            <td className="pr-3">{x.estado ?? "Sin dato"}</td>
                            <td className="whitespace-nowrap tabular-nums">{textoDistancia(x.metros)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {vistos.length > MAX_FILAS && <p className="mt-2 text-xs text-stone-600">Los {MAX_FILAS} más cercanos.</p>}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs leading-relaxed text-stone-600">
        Fuente: trámites ambientales con resolución de fondo, con las coordenadas de la última visita técnica o, si faltan, las de la solicitud. Del registro anterior de trámites se ubican {datos.permisos.filter((x) => x.enlace.startsWith("/historico")).length.toLocaleString("es-CO")} de los {datos.total.toLocaleString("es-CO")} con resolución de fondo; no se incluyen los demás, sin coordenadas, ni los negados, desistidos o rechazados. La distancia no indica si el trámite está sobre la misma corriente. La vigencia se confirma en cada expediente.
      </p>
    </TarjetaTablero>
  );
}
