"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { ordenarSismos, type ClaveOrden, type Orden } from "@/lib/red-monitoreo-sismos-orden";

type NivelVisto = { nombre: string; color: string; tinta: string };

/** El nivel de movimiento con su color; sin nivel, la estación no distinguió el sismo del ruido. */
export const NivelSismo = ({ nivel }: { nivel: NivelVisto | null }) =>
  nivel ? (
    <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold" style={{ background: nivel.color, color: nivel.tinta }}>{nivel.nombre}</span>
  ) : (
    <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs text-stone-600 ring-1 ring-stone-300">No se distingue del ruido de fondo</span>
  );

export type FilaSismo = {
  id: string; fecha: string; fechaTexto: string; magnitud: number; lugar: string;
  /** Municipio de la jurisdicción donde estuvo el epicentro; null, fuera de ella. */
  municipio: string | null;
  profundidad: number; pga: number | null; nivel: NivelVisto | null; estacion: string | null; enlace: string; usgs: string;
};

const EN_LISTA = 8;

const COLUMNAS: { clave: ClaveOrden | null; nombre: string }[] = [
  { clave: "fecha", nombre: "Fecha y hora" },
  { clave: "magnitud", nombre: "Magnitud" },
  { clave: "lugar", nombre: "Localización" },
  { clave: "municipio", nombre: "Epicentro" },
  { clave: "profundidad", nombre: "Profundidad" },
  { clave: "pga", nombre: "Movimiento máximo" },
  { clave: null, nombre: "Fuente" },
];
const DE_TEXTO: ClaveOrden[] = ["lugar", "municipio"];

const EN_CELULAR: { nombre: string; orden: Orden }[] = [
  { nombre: "Más recientes", orden: { clave: "fecha", sube: false } },
  { nombre: "Más antiguos", orden: { clave: "fecha", sube: true } },
  { nombre: "Mayor magnitud", orden: { clave: "magnitud", sube: false } },
  { nombre: "Mayor movimiento", orden: { clave: "pga", sube: false } },
  { nombre: "Más profundos", orden: { clave: "profundidad", sube: false } },
  { nombre: "Menos profundos", orden: { clave: "profundidad", sube: true } },
];

export function TablaSismos({ filas, elegido }: { filas: FilaSismo[]; elegido: string | null }) {
  const [orden, setOrden] = useState<Orden>({ clave: "fecha", sube: false });
  const [todos, setTodos] = useState(false);
  const ordenadas = ordenarSismos(filas, orden);
  const lista = todos ? ordenadas : ordenadas.slice(0, EN_LISTA);
  const enCelular = EN_CELULAR.findIndex((o) => o.orden.clave === orden.clave && o.orden.sube === orden.sube);

  return (
    <>
      <label className="flex items-center gap-2 border-b border-stone-100 px-3 py-2 text-xs font-medium text-stone-600 sm:hidden print:hidden">
        Ordenar por
        <select value={enCelular} onChange={(e) => setOrden(EN_CELULAR[Number(e.target.value)]!.orden)} className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900">
          {enCelular < 0 && <option value={-1}>Columna elegida</option>}
          {EN_CELULAR.map((o, i) => <option key={o.nombre} value={i}>{o.nombre}</option>)}
        </select>
      </label>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
            <tr>
              {COLUMNAS.map(({ clave, nombre }) => {
                const activa = clave === orden.clave;
                const Flecha = !activa ? ArrowUpDown : orden.sube ? ArrowUp : ArrowDown;
                return (
                  <th key={nombre} scope="col" aria-sort={activa ? (orden.sube ? "ascending" : "descending") : undefined} className="px-3 py-2 font-medium">
                    {clave ? (
                      <button type="button" onClick={() => setOrden({ clave, sube: activa ? !orden.sube : DE_TEXTO.includes(clave) })} className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-stone-900 ${activa ? "font-semibold text-stone-900" : ""}`}>
                        {nombre}
                        <Flecha className={`h-3 w-3 ${activa ? "" : "text-stone-400"}`} aria-hidden />
                      </button>
                    ) : nombre}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {lista.map((s) => (
              <tr key={s.id} className={s.id === elegido ? "bg-cdmb-50" : undefined}>
                <th scope="row" className="px-3 py-1.5 text-left font-medium">
                  <Link prefetch={false} scroll={false} href={s.enlace} className="text-cdmb-700 hover:underline" aria-current={s.id === elegido ? "true" : undefined}>{s.fechaTexto}</Link>
                </th>
                <td className="px-3 py-1.5 tabular-nums">{s.magnitud.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                <td className="px-3 py-1.5">{s.lugar}</td>
                <td className="px-3 py-1.5">{s.municipio ? <span className="font-medium text-cdmb-800">En {s.municipio}</span> : <span className="text-stone-600">Fuera de la jurisdicción</span>}</td>
                <td className="px-3 py-1.5 tabular-nums">{Math.round(s.profundidad).toLocaleString("es-CO")} km</td>
                <td className="px-3 py-1.5">{s.nivel ? <><NivelSismo nivel={s.nivel} /> <span className="text-xs text-stone-600">{s.estacion}</span></> : <span className="text-xs text-stone-600">Sin registro en dos estaciones</span>}</td>
                <td className="px-3 py-1.5"><a href={s.usgs} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">USGS</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filas.length > EN_LISTA && (
        <p className="border-t border-stone-100 px-3 py-2 text-xs print:hidden">
          <button type="button" onClick={() => setTodos(!todos)} className="font-medium text-cdmb-700 hover:underline">{todos ? `Ver solo ${EN_LISTA}` : `Ver los ${filas.length.toLocaleString("es-CO")} sismos`}</button>
        </p>
      )}
    </>
  );
}
