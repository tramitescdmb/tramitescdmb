"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { CLASES, contar, porExceso, RADIOS, textoDistancia, type Cercano, type PuntoCruce, type Radio } from "@/lib/red-monitoreo-cruce";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { COLUMNA } from "@/lib/red-monitoreo-panorama-vistas";
import { lugaresDeZona, type Zona } from "@/lib/red-monitoreo-zonas";
import { NUMERADOS } from "@/components/red-monitoreo/Relieve";

const PRIMEROS = 4;
const color = ({ kg, admite }: { kg: number; admite: number | null }) => (admite === null ? COLUMNA.sin : kg > admite ? COLUMNA.pasa : COLUMNA.cabe);
const balance = ({ kg, admite }: { kg: number; admite: number | null }) => (admite === null ? "Sin objetivo de calidad" : `${kg > admite ? "Sobran" : "Margen de"} ${kilos(Math.abs(kg - admite))} kg/día`);

/** Los puntos por los que conviene empezar. Al elegir uno, el mapa se acerca y muestra sus trámites. */
export function PuntosCarga({ puntos, alElegir }: { puntos: PuntoPanorama[]; alElegir: (p: PuntoPanorama) => void }) {
  const lista = porExceso(puntos.flatMap((p) => (p.carga ? [{ p, kg: p.carga.kg, admite: p.carga.admite }] : [])));
  if (!lista.length) return null;
  const sobran = lista.some((x) => x.admite !== null && x.kg > x.admite);
  return (
    <div className="border-b border-stone-200 px-4 py-3">
      <h3 className="text-sm font-semibold text-stone-900">{sobran ? "Puntos con mayor exceso de carga" : "Puntos con menos margen de carga"}</h3>
      <p className="text-xs text-stone-600">Elija uno para ver los trámites cercanos.</p>
      <ul className="mt-2 space-y-1">
        {lista.slice(0, PRIMEROS).map((x) => (
          <li key={x.p.id}>
            <button type="button" onClick={() => alElegir(x.p)} className="flex w-full items-center gap-2 rounded-md border border-stone-200 px-2.5 py-1.5 text-left hover:bg-stone-50">
              <span className="h-7 w-1.5 flex-none rounded-full" style={{ backgroundColor: color(x) }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-stone-900">{x.p.codigo}</span>
                <span className="block text-xs text-stone-600">{x.p.carga!.corriente}. {balance(x)}</span>
              </span>
              <ChevronRight className="h-4 w-4 flex-none text-stone-500" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Las primeras zonas por visitar, con el número que llevan en el mapa. */
export function ZonasPanel({ zonas, alElegir, alVerTodas }: { zonas: Zona[]; alElegir: (id: string) => void; alVerTodas: () => void }) {
  return (
    <div className="border-b border-stone-200 px-4 py-3">
      <h3 className="text-sm font-semibold text-stone-900">Zonas por visitar primero</h3>
      <p className="text-xs text-stone-600">Donde sobra más carga. Elija una para acercarse.</p>
      <ol className="mt-2 space-y-1">
        {zonas.slice(0, PRIMEROS).map((z) => {
          const { municipios, corrientes } = lugaresDeZona(z);
          return (
            <li key={z.puntos[0].id}>
              <button type="button" onClick={() => alElegir(z.puntos[0].id)} className="flex w-full items-center gap-2.5 rounded-md border border-stone-200 px-2.5 py-1.5 text-left hover:bg-stone-50">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#1c4a36] text-xs font-semibold text-white">{z.n}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-stone-900">{municipios.join(", ")}</span>
                  <span className="block text-xs text-stone-600">{corrientes[0]}. {z.puntos.length === 1 ? "1 punto" : `${z.puntos.length} puntos`}, sobran hasta {kilos(z.puntos[0].exceso)} kg/día</span>
                </span>
                <ChevronRight className="h-4 w-4 flex-none text-stone-500" aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={alVerTodas} className="mt-2 text-xs font-semibold text-cdmb-700 hover:underline">{zonas.length > 1 ? `Ver las ${zonas.length} zonas con sus veredas` : "Ver la zona con sus veredas"}</button>
    </div>
  );
}

type Props = { punto: PuntoCruce; cerca: Cercano[]; km: Radio; alCambiar: (km: Radio) => void; alVolver: () => void; alVerTodos: () => void; volver: string };

/** El punto elegido: cuánta carga lleva y qué trámites tiene alrededor, con los números del mapa. */
export function PuntoCarga({ punto, cerca, km, alCambiar, alVolver, alVerTodos, volver }: Props) {
  return (
    <div className="flex-1 px-4 py-3">
      <button type="button" onClick={alVolver} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Volver a {volver}
      </button>
      <div className="mt-2 flex gap-3">
        <span className="w-1.5 flex-none rounded-full" style={{ backgroundColor: color(punto) }} aria-hidden />
        <div>
          <h3 className="text-sm font-semibold text-stone-900">{punto.codigo}</h3>
          <p className="text-xs text-stone-600">{punto.lugar}</p>
          <p className="mt-1 text-xl font-semibold leading-tight tabular-nums text-stone-900">{balance(punto)}</p>
          <p className="text-xs tabular-nums text-stone-600">Lleva {kilos(punto.kg)} kg/día de DBO5{punto.admite !== null && ` y admite ${kilos(punto.admite)}`}.</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">Trámites con resolución</h3>
        <div role="group" aria-label="Distancia al punto" className="flex gap-0.5 rounded-md border border-stone-200 p-0.5">
          {RADIOS.map((r) => (
            <button key={r} type="button" aria-pressed={r === km} onClick={() => alCambiar(r)} className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${r === km ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>{r} km</button>
          ))}
        </div>
      </div>
      {cerca.length === 0 && <p className="mt-2 text-xs text-stone-700">Ninguno ubicado a {km} km o menos.</p>}
      <ul className="mt-2 grid grid-cols-2 gap-1.5">
        {contar(cerca).map(({ clase, n }) => (
          <li key={clase} className="flex items-center gap-1.5 text-xs text-stone-700">
            <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[clase].color }} aria-hidden />
            <span><strong className="tabular-nums text-stone-900">{n}</strong> {n === 1 ? CLASES[clase].uno : CLASES[clase].varios}</span>
          </li>
        ))}
      </ul>
      {cerca.length > 0 && (
        <>
          <p className="mt-3 text-xs font-medium text-stone-600">Para revisar primero: vertimientos y, luego, los más cercanos</p>
          <ol className="mt-1 divide-y divide-stone-100">
            {cerca.slice(0, NUMERADOS).map((x, i) => (
              <li key={x.clave} className="flex gap-2 py-2 text-xs text-stone-600">
                <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] font-semibold text-white" style={{ backgroundColor: CLASES[x.clase].color }}>{i + 1}</span>
                <div className="min-w-0">
                  <Link prefetch={false} href={x.enlace} className="font-semibold text-cdmb-700 hover:underline">{x.numero}</Link>
                  <p className="text-stone-800">{x.tipo}</p>
                  <p>{[x.fecha, x.estado, `a ${textoDistancia(x.metros)}`].filter(Boolean).join(", ")}</p>
                </div>
              </li>
            ))}
          </ol>
          {cerca.length > NUMERADOS && <button type="button" onClick={alVerTodos} className="text-xs font-semibold text-cdmb-700 hover:underline">Ver los {cerca.length} trámites</button>}
        </>
      )}
    </div>
  );
}
