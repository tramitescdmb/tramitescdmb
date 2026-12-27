"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { useCobertura } from "@/components/red-monitoreo/Cobertura";
import { SelectorFecha } from "@/components/red-monitoreo/SelectorFecha";
import { Alcance } from "@/components/red-monitoreo/UltimoDato";
import { PERIODOS, rangoDe, type ClavePeriodo, type Rango } from "@/lib/red-monitoreo";

/**
 * Fechas libres con accesos rápidos. Un acceso rápido viaja como `periodo` y no como fechas: así, al cambiar
 * de estación o de parámetro, «Toda la serie» sigue siendo toda la serie. No deja escoger fechas fuera de `limites`,
 * que son las primeras y últimas con datos.
 */
export function CampoPeriodo({ desde, hasta, clave, disponible, limites = disponible, meses, conRapidos = true }: { desde: string; hasta: string; clave: ClavePeriodo | null; disponible: Rango; limites?: Rango; /** Meses con datos, «AAAA-MM». */ meses?: string[]; conRapidos?: boolean }) {
  const cobertura = useCobertura();
  const [valor, setValor] = useState({ desde, hasta, clave });
  const dentro = (f: string) => (f < limites.desde ? limites.desde : f > limites.hasta ? limites.hasta : f);
  const poner = (v: typeof valor) => {
    setValor(v);
    // «Toda la serie» cuenta con cualquier dato, aunque el parámetro que se elija después llegue más atrás.
    if (v.clave === "todo") cobertura?.periodo(limites);
    else if (v.desde && v.hasta) cobertura?.periodo(v.desde <= v.hasta ? { desde: dentro(v.desde), hasta: dentro(v.hasta) } : { desde: dentro(v.hasta), hasta: dentro(v.desde) });
  };
  /** Si el inicio queda después del final, el otro extremo se abre hasta el límite. */
  const escoger = (campo: "desde" | "hasta", f: string) => {
    const v = { ...valor, clave: null, [campo]: f };
    if (v.desde > v.hasta) {
      if (campo === "desde") v.hasta = limites.hasta;
      else v.desde = limites.desde;
    }
    poner(v);
  };
  const rapidos = conRapidos ? PERIODOS.filter((p) => p.clave === "todo" || p.clave === clave || rangoDe(p.clave, disponible).desde > disponible.desde) : [];
  const fechas = valor.clave === null;
  return (
    <fieldset className="contents">
      <SelectorFecha rotulo="Desde" valor={valor.desde} limites={limites} meses={meses} extremo="desde" onChange={(f) => escoger("desde", f)} />
      <SelectorFecha rotulo="Hasta" valor={valor.hasta} limites={limites} meses={meses} extremo="hasta" onChange={(f) => escoger("hasta", f)} />
      {fechas && (
        <>
          <input type="hidden" name="desde" value={valor.desde} />
          <input type="hidden" name="hasta" value={valor.hasta} />
        </>
      )}
      {valor.clave && <input type="hidden" name="periodo" value={valor.clave} />}
      {conRapidos && (
      <div className="order-last col-span-full flex w-full flex-wrap items-center gap-2">
        {rapidos.map((p) => (
          <button
            key={p.clave}
            type="button"
            aria-pressed={valor.clave === p.clave}
            onClick={(e) => {
              const formulario = e.currentTarget.form;
              flushSync(() => poner({ clave: p.clave, ...rangoDe(p.clave, disponible) }));
              formulario?.requestSubmit();
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium ${valor.clave === p.clave ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
          >
            {p.nombre}
          </button>
        ))}
        <Alcance disponible={limites} />
      </div>
      )}
    </fieldset>
  );
}
