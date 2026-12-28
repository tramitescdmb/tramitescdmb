"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pause, Play } from "lucide-react";
import type { Rango } from "@/lib/red-monitoreo";
import { SelectorFecha } from "@/components/red-monitoreo/SelectorFecha";

/** Lo que dura cada año en pantalla cuando se reproducen seguidos. */
const PASO = 4000;

type Props = {
  ruta: string;
  /** Los demás filtros de la pantalla, que se conservan al cambiar las fechas. */
  filtros?: Record<string, string | null>;
  /** Null: lo último cargado. */
  periodo: Rango | null;
  limites: Rango;
  meses: string[];
  anios: string[];
  /** Permite pasar los años uno tras otro. */
  reproducir?: boolean;
  className?: string;
};

/** Desde y Hasta, un botón por año y la vuelta a lo último cargado. Todo lo de la pantalla sigue este periodo. */
export function PeriodoPanorama({ ruta, filtros = {}, periodo, limites, meses, anios, reproducir = false, className = "" }: Props) {
  const router = useRouter();
  const [esperando, cambiar] = useTransition();
  const [enMarcha, setEnMarcha] = useState(false);
  const de = (anio: string): Rango => ({ desde: `${anio}-01-01` < limites.desde ? limites.desde : `${anio}-01-01`, hasta: `${anio}-12-31` > limites.hasta ? limites.hasta : `${anio}-12-31` });
  const actual = periodo && anios.find((a) => de(a).desde === periodo.desde && de(a).hasta === periodo.hasta);
  const ir = (r: Rango | null) => {
    const q = new URLSearchParams(Object.entries({ ...filtros, ...r }).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    cambiar(() => router.push(q.size ? `${ruta}?${q}` : ruta, { scroll: false }));
  };
  const elegir = (r: Rango | null) => {
    setEnMarcha(false);
    ir(r);
  };

  useEffect(() => {
    if (!enMarcha || esperando) return;
    const siguiente = anios[anios.indexOf(actual || "") + 1];
    const reloj = setTimeout(() => (siguiente ? ir(de(siguiente)) : setEnMarcha(false)), actual ? PASO : 0);
    return () => clearTimeout(reloj);
    // `ir` y `de` solo dependen de las propiedades, que cambian con `actual`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enMarcha, esperando, actual]);

  const boton = (activo: boolean) => `rounded px-2.5 py-2 text-[13px] font-medium tabular-nums ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`;
  return (
    <div role="group" aria-label="Periodo" aria-busy={esperando} className={`flex flex-wrap items-end gap-x-3 gap-y-2 print:hidden ${className}`}>
      <SelectorFecha key={`d${periodo?.desde}`} rotulo="Desde" valor={periodo?.desde ?? ""} limites={limites} meses={meses} extremo="desde" onChange={(f) => elegir({ desde: f, hasta: periodo && periodo.hasta >= f ? periodo.hasta : limites.hasta })} />
      <SelectorFecha key={`h${periodo?.hasta}`} rotulo="Hasta" valor={periodo?.hasta ?? ""} limites={limites} meses={meses} extremo="hasta" onChange={(f) => elegir({ desde: periodo && periodo.desde <= f ? periodo.desde : limites.desde, hasta: f })} />
      <div className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-0.5">
        <button type="button" aria-pressed={!periodo} onClick={() => elegir(null)} className={boton(!periodo)}>Últimos datos</button>
        {anios.map((a) => (
          <button key={a} type="button" aria-pressed={a === actual} onClick={() => elegir(de(a))} className={boton(a === actual)}>{a}</button>
        ))}
      </div>
      {reproducir && anios.length > 1 && (
        <button type="button" onClick={() => {
          if (!enMarcha && actual === anios.at(-1)) ir(de(anios[0]));
          setEnMarcha(!enMarcha);
        }} className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-[13px] font-medium text-stone-800 hover:bg-stone-50">
          {enMarcha ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {enMarcha ? "Detener" : "Ver año por año"}
        </button>
      )}
      {esperando && <LoaderCircle className="mb-2 h-5 w-5 animate-spin text-cdmb-600" aria-label="Consultando el periodo" />}
    </div>
  );
}
