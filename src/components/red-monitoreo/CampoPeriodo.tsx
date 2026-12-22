"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { PERIODOS, rangoDe, type ClavePeriodo, type Rango } from "@/lib/red-monitoreo";

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const fecha = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Fechas libres con accesos rápidos. Un acceso rápido viaja como `periodo` y no como fechas: así, al cambiar
 * de estación o de parámetro, «Toda la serie» sigue siendo toda la serie.
 */
export function CampoPeriodo({ desde, hasta, clave, disponible }: { desde: string; hasta: string; clave: ClavePeriodo | null; disponible: Rango }) {
  const [valor, setValor] = useState({ desde, hasta, clave });
  const rapidos = PERIODOS.filter((p) => p.clave === "todo" || p.clave === clave || rangoDe(p.clave, disponible).desde > disponible.desde);
  const fechas = valor.clave === null;
  return (
    <fieldset className="contents">
      <label className="text-xs font-medium text-stone-600">
        Desde
        <input type="date" name={fechas ? "desde" : undefined} value={valor.desde} onChange={(e) => setValor({ ...valor, clave: null, desde: e.target.value })} className={CAMPO} />
      </label>
      <label className="text-xs font-medium text-stone-600">
        Hasta
        <input type="date" name={fechas ? "hasta" : undefined} value={valor.hasta} onChange={(e) => setValor({ ...valor, clave: null, hasta: e.target.value })} className={CAMPO} />
      </label>
      {valor.clave && <input type="hidden" name="periodo" value={valor.clave} />}
      <div className="order-last col-span-full flex flex-wrap items-center gap-2">
        {rapidos.map((p) => (
          <button
            key={p.clave}
            type="button"
            aria-pressed={valor.clave === p.clave}
            onClick={(e) => {
              const formulario = e.currentTarget.form;
              flushSync(() => setValor({ clave: p.clave, ...rangoDe(p.clave, disponible) }));
              formulario?.requestSubmit();
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium ${valor.clave === p.clave ? "bg-stone-900 text-white" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
          >
            {p.nombre}
          </button>
        ))}
        <p className="text-xs text-stone-600 sm:ml-auto">
          Datos disponibles: {fecha(disponible.desde)} a {fecha(disponible.hasta)}
        </p>
      </div>
    </fieldset>
  );
}
