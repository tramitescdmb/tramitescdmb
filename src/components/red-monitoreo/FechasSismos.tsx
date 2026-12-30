"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { SelectorFecha } from "@/components/red-monitoreo/SelectorFecha";
import type { Periodo } from "@/lib/red-monitoreo-sismos";
import type { Rango } from "@/lib/red-monitoreo";

/** Desde y Hasta, los periodos rápidos y un botón por año. */
export function FechasSismos({ ruta, filtros, desde, hasta, clave, limites, rapidos, porDefecto = "365" }: { /** El que se usa cuando la dirección no trae periodo. */ porDefecto?: Periodo; rapidos: [Periodo, string][]; ruta: string; filtros: Record<string, string | null>; desde: string; hasta: string; clave: Periodo | null; limites: Rango }) {
  const router = useRouter();
  const [esperando, cambiar] = useTransition();
  const ir = (fechas: Record<string, string | null>) => {
    const q = new URLSearchParams(Object.entries({ ...filtros, ...fechas }).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    cambiar(() => router.push(q.size ? `${ruta}?${q}` : ruta, { scroll: false }));
  };
  const [primero, ultimo] = [Number(limites.desde.slice(0, 4)), Number(limites.hasta.slice(0, 4))];
  const anios = Array.from({ length: ultimo - primero + 1 }, (_, i) => {
    const a = primero + i;
    return { nombre: String(a), desde: `${a}-01-01` < limites.desde ? limites.desde : `${a}-01-01`, hasta: `${a}-12-31` > limites.hasta ? limites.hasta : `${a}-12-31` };
  });
  const boton = (activo: boolean) => `rounded px-2 py-1.5 text-[13px] font-medium tabular-nums ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`;

  return (
    <div role="group" aria-label="Periodo de los sismos" aria-busy={esperando} className="flex flex-wrap items-end gap-2 print:hidden">
      <SelectorFecha key={`d${desde}`} rotulo="Desde" valor={desde} limites={limites} extremo="desde" onChange={(f) => ir({ desde: f, hasta: hasta >= f ? hasta : limites.hasta })} />
      <SelectorFecha key={`h${hasta}`} rotulo="Hasta" valor={hasta} limites={limites} extremo="hasta" onChange={(f) => ir({ desde: desde <= f ? desde : limites.desde, hasta: f })} />
      <div className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-1">
        {rapidos.map(([p, nombre]) => (
          <button key={p} type="button" aria-pressed={p === clave} onClick={() => ir({ periodo: p === porDefecto ? null : p })} className={boton(p === clave)}>{nombre}</button>
        ))}
        {anios.map((a) => (
          <button key={a.nombre} type="button" aria-pressed={!clave && a.desde === desde && a.hasta === hasta} onClick={() => ir({ desde: a.desde, hasta: a.hasta })} className={boton(!clave && a.desde === desde && a.hasta === hasta)}>{a.nombre}</button>
        ))}
      </div>
      {esperando && <LoaderCircle className="mb-2 h-5 w-5 animate-spin text-cdmb-600" aria-label="Consultando el periodo" />}
    </div>
  );
}
