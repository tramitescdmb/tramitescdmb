"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, MapPinned, Navigation, Stamp } from "lucide-react";
import { CLASES, contar, textoDistancia, type Cercano } from "@/lib/red-monitoreo-cruce";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { lugarDeZona, motivo, NIVELES, ORDEN_NIVEL, RADIO_ZONA, veredasDeZona, type Nivel, type Zona } from "@/lib/red-monitoreo-zonas";
import { TarjetaTablero } from "@/components/tablero";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { NUMERADOS } from "@/components/red-monitoreo/MapaPanorama";

const PRIMERAS = 10;
const EN_PANEL = 6;
const MAX_FILAS = 25;

const Numero = ({ n, nivel }: { n: number; nivel: Nivel }) => (
  <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-semibold [print-color-adjust:exact]" style={{ backgroundColor: NIVELES[nivel].fondo, color: NIVELES[nivel].texto }}>{n}</span>
);

/** El filtro por prioridad y las primeras zonas, al lado del mapa. */
export function PanelZonas({ zonas, todas, evaluados, nivel, alFiltrar, alElegir }: { zonas: Zona[]; todas: Zona[]; /** Puntos con muestras y objetivo de calidad en el periodo. */ evaluados: number; nivel: Nivel | null; alFiltrar: (n: Nivel | null) => void; alElegir: (id: string) => void }) {
  if (!evaluados) return <p className="flex-1 px-4 py-3 text-sm text-stone-700">Sin muestras con objetivo de calidad en estas fechas.</p>;
  return (
    <div className="flex-1 px-4 py-3">
      <p className="text-sm font-semibold text-stone-900">{plural(todas.length, "zona por visitar", "zonas por visitar")}</p>
      <div role="group" aria-label="Prioridad" className="mt-2 grid grid-cols-3 gap-1.5">
        {ORDEN_NIVEL.map((k) => (
          <button key={k} type="button" aria-pressed={k === nivel} onClick={() => alFiltrar(k === nivel ? null : k)} className={`rounded-md border px-2 py-1.5 text-left ${k === nivel ? "border-cdmb-700 bg-cdmb-100" : "border-stone-200 hover:bg-stone-50"}`}>
            <span className="flex items-center gap-1.5 text-xs text-stone-700"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: NIVELES[k].fondo }} aria-hidden />{NIVELES[k].nombre}</span>
            <span className="block text-xl font-semibold tabular-nums text-stone-900">{todas.filter((z) => z.nivel === k).length}</span>
          </button>
        ))}
      </div>
      {todas.length > 0 && !zonas.length && <p className="mt-3 text-sm text-stone-600">No hay zonas de prioridad {nivel && NIVELES[nivel].nombre.toLowerCase()}. Toque otra vez el botón para quitar el filtro.</p>}
      <ol className="mt-3 space-y-1">
        {zonas.slice(0, EN_PANEL).map((z) => (
          <li key={z.id}>
            <button type="button" onClick={() => alElegir(z.id)} className="flex w-full items-center gap-2.5 rounded-md border border-stone-200 px-2.5 py-1.5 text-left hover:bg-stone-50">
              <Numero {...z} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-tight text-stone-900">{lugarDeZona(z).corriente}</span>
                <span className="block text-xs text-stone-600">{lugarDeZona(z).municipio}</span>
              </span>
              <ChevronRight className="h-4 w-4 flex-none text-stone-500" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      {zonas.length > EN_PANEL && <p className="mt-2 text-xs text-stone-600">La lista completa está debajo del mapa.</p>}
    </div>
  );
}

/** Una zona: por qué ir, qué puntos cubre y qué trámites revisar, con los números del mapa. */
export function PanelZona({ zona, tramites, proximos, alVolver }: { zona: Zona; tramites: Cercano[] | null; /** Los más próximos por fuera de la zona, cuando adentro no hay. */ proximos: Cercano[]; alVolver: () => void }) {
  const { municipio, corriente } = lugarDeZona(zona);
  const [centro] = zona.puntos;
  const veredas = veredasDeZona(zona, tramites ?? []);
  return (
    <div className="flex-1 px-4 py-3">
      <button type="button" onClick={alVolver} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Todas las zonas
      </button>
      <div className="mt-2 flex gap-2.5">
        <Numero {...zona} />
        <div>
          <h3 className="font-semibold leading-tight text-stone-900">{corriente}</h3>
          <p className="text-xs text-stone-600">{municipio}. Prioridad {NIVELES[zona.nivel].nombre.toLowerCase()}</p>
        </div>
      </div>
      <p className="mt-2 text-sm font-medium text-stone-900">{motivo(centro)}</p>
      {veredas.length > 0 && <p className="mt-1 text-xs text-stone-700"><strong className="font-semibold">Veredas:</strong> {veredas.join(", ")}</p>}
      <a href={`https://www.google.com/maps/search/?api=1&query=${centro.lat},${centro.lon}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 rounded border border-stone-300 px-2 py-1 text-xs font-medium text-cdmb-700 hover:bg-stone-50">
        <Navigation className="h-3.5 w-3.5" aria-hidden />
        Cómo llegar
      </a>
      <h4 className="mt-4 text-xs font-semibold text-stone-900">Puntos donde se toma la muestra de agua</h4>
      <ul className="mt-1 space-y-1 text-xs text-stone-700">
        {zona.puntos.map((p) => <li key={p.id} className="flex items-start gap-1.5"><span className="mt-0.5 h-2.5 w-2.5 flex-none rounded-sm" style={{ backgroundColor: NIVELES[p.nivel].fondo }} aria-hidden /><span><strong className="text-stone-900">{p.codigo}.</strong> {motivo(p)}{p.fecha && `, muestra del ${fechaTexto(p.fecha)}`}</span></li>)}
      </ul>
      {tramites && (
        <>
          <h4 className="mt-4 text-xs font-semibold text-stone-900">{tramites.length ? `Trámites ambientales con resolución de fondo: ${tramites.length}${tramites.length > NUMERADOS ? `. Primeros ${NUMERADOS} por revisar` : ""}` : `No hay trámites ambientales con resolución de fondo ubicados a ${RADIO_ZONA} km o menos`}</h4>
          {!tramites.length && proximos.length > 0 && <p className="mt-1 text-xs text-stone-700">Los más próximos, por fuera de la zona:</p>}
          <ol className="divide-y divide-stone-100">
            {(tramites.length ? tramites.slice(0, NUMERADOS) : proximos).map((x, i) => (
              <li key={x.clave} className="flex gap-2 py-1.5 text-xs text-stone-600">
                <span className={`flex flex-none items-center justify-center rounded-full text-[11px] font-semibold text-white ${tramites.length ? "h-5 w-5" : "mt-1 h-2.5 w-2.5"}`} style={{ backgroundColor: CLASES[x.clase].color }}>{tramites.length > 0 && i + 1}</span>
                <div className="min-w-0">
                  <Link prefetch={false} href={x.enlace} className="font-semibold text-cdmb-700 hover:underline">{x.numero}</Link>
                  <p>{x.tipo}, a {textoDistancia(x.metros)}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

/** Los trámites de la zona elegida, para llevarlos a la salida. */
function Expedientes({ zona, tramites }: { zona: Zona; tramites: Cercano[] }) {
  return (
    <TarjetaTablero icon={Stamp} titulo={`Zona ${zona.n}: trámites con resolución por revisar`} descripcion={contar(tramites).map(({ clase, n }) => plural(n, CLASES[clase].uno, CLASES[clase].varios)).join(", ")} className="print:break-inside-auto!">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-stone-200 text-left text-stone-600">
            <tr>{["Trámite", "Tipo", "Vereda", "Fecha", "Estado", "Distancia al punto de monitoreo"].map((t) => <th key={t} scope="col" className="py-1.5 pr-3 font-medium">{t}</th>)}</tr>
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
      </div>
      <p className="mt-3 text-xs text-stone-600">{tramites.length > MAX_FILAS && `Primeros ${MAX_FILAS} de ${tramites.length}. `}La distancia es en línea recta hasta {zona.puntos[0].codigo}; no indica si el trámite está aguas arriba. La cercanía no prueba que un trámite cause el incumplimiento. La vigencia se confirma en cada expediente.</p>
    </TarjetaTablero>
  );
}

type Props = { lugar: string; zonas: Zona[]; elegida: Zona | null; tramites: Cercano[] | null; /** Trámites de cada zona. Null para quien no puede consultar SINCA. */ contarTramites: ((z: Zona) => Cercano[]) | null; alElegir: (id: string) => void };

/** La lista de zonas, una por fila, en orden de prioridad. */
export function ZonasVisita({ lugar, zonas, elegida, tramites, contarTramites, alElegir }: Props) {
  const [completa, setCompleta] = useState(false);
  if (elegida && tramites?.length) return <Expedientes zona={elegida} tramites={tramites} />;
  if (!zonas.length) return null;
  const filas = completa ? zonas : zonas.slice(0, PRIMERAS);
  return (
    <TarjetaTablero icon={MapPinned} titulo={`Programación de visitas en ${lugar}`} descripcion="En orden de prioridad. Elija una zona para verla en el mapa" className="print:break-inside-auto!">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
            <tr>{["Zona", "Lugar", "Motivo de la visita", "Puntos", ...(contarTramites ? ["Vertimientos", "Otros trámites"] : [])].map((t, i) => <th key={t} scope="col" className={`py-2 pr-3 font-medium ${i > 2 ? "text-right" : ""} ${i === 3 || i === 5 ? "max-sm:hidden" : ""}`}>{t}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-stone-800">
            {filas.map((z) => {
              const suyos = contarTramites?.(z);
              const vertimientos = suyos?.filter((x) => x.clase === "vertimiento").length ?? 0;
              return (
                <tr key={z.id} className="hover:bg-stone-50">
                  <td className="py-2 pr-3"><Numero {...z} /></td>
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <button type="button" onClick={() => alElegir(z.id)} className="text-left font-semibold text-cdmb-700 hover:underline">{lugarDeZona(z).corriente}</button>
                    <span className="block text-xs text-stone-600">{[lugarDeZona(z).municipio, z.puntos[0].vereda && `vereda ${z.puntos[0].vereda}`].filter(Boolean).join(", ")}</span>
                  </th>
                  <td className="py-2 pr-3">{motivo(z.puntos[0])}</td>
                  <td className="py-2 pr-3 text-right tabular-nums max-sm:hidden">{z.puntos.length}</td>
                  {suyos && <td className="py-2 pr-3 text-right font-semibold tabular-nums">{vertimientos}</td>}
                  {suyos && <td className="py-2 pr-3 text-right tabular-nums max-sm:hidden">{suyos.length - vertimientos}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {contarTramites && <p className="mt-3 text-xs text-stone-600">Un trámite puede contar en dos zonas vecinas.</p>}
      {zonas.length > PRIMERAS && <button type="button" onClick={() => setCompleta(!completa)} className="mt-3 text-sm font-semibold text-cdmb-700 hover:underline print:hidden">{completa ? `Ver solo las ${PRIMERAS} primeras` : `Ver las ${zonas.length} zonas`}</button>}
      <div className="mt-4 border-t border-stone-200 pt-3">
        <Presentacion
          item={{
            algoritmo: `Agrupación por proximidad: ${RADIO_ZONA} km alrededor del punto más crítico`,
            mide: "Puntos con exceso de carga de DBO5 o donde los resultados no cumplen los objetivos de calidad. No entran los que cumplen el 80 % o más con el valor central de cada parámetro dentro de su objetivo, ni los que no tienen objetivo.",
            objetivo: "Programar las visitas de control por zonas y revisar en la misma salida los trámites cercanos.",
          }}
        />
      </div>
    </TarjetaTablero>
  );
}
