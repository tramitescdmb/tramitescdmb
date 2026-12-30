import { Fragment } from "react";
import { Palette } from "lucide-react";
import { ESCALAS, SIN_DATO, type ClaveEscala } from "@/lib/red-monitoreo-panorama-vistas";

/** Qué quiere decir cada color de lo que está a la vista. */
export function TablaColores({ titulo, escalas, impresas = [], sinDato = true, className = "" }: { titulo: string; escalas: ClaveEscala[]; /** Las que en pantalla ya están encima del mapa y solo salen impresas. */ impresas?: ClaveEscala[]; sinDato?: boolean; className?: string }) {
  return (
    <section className={`[print-color-adjust:exact] ${className}`} aria-label={titulo}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <Palette className="h-4 w-4 text-cdmb-600" aria-hidden />
        {titulo}
        {sinDato && <span className="ml-auto flex items-center gap-1.5 text-xs font-normal text-stone-600">
          <span className="h-3.5 w-3.5 rounded-sm border border-stone-300" style={{ backgroundColor: SIN_DATO }} aria-hidden />
          Sin dato
        </span>}
      </h3>
      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        {escalas.map((k) => (
          <div key={k} className={impresas.includes(k) ? "hidden print:block" : undefined}>
            <p className="text-xs font-semibold text-stone-900">{ESCALAS[k].nombre}</p>
            <p className="text-xs leading-snug text-stone-600">{ESCALAS[k].mide}</p>
            <ul className="mt-1.5 space-y-1">
              {ESCALAS[k].pasos.map((p) => (
                <li key={p.nombre} className="flex items-center gap-2 text-xs text-stone-800">
                  <span className="h-4 w-7 flex-none rounded-sm border border-stone-300" style={{ backgroundColor: p.fondo }} aria-hidden />
                  {p.nombre}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Con explicaciones largas, menos columnas y más anchas. */
const LARGA = 45;
const partes = (nombre: string) => {
  const i = nombre.indexOf(": ");
  return i < 0 ? [nombre, ""] : [nombre.slice(0, i), nombre.slice(i + 2)];
};

/**
 * La misma tabla en una franja encima del mapa, para leer los colores sin bajar. Los nombres van en una columna y
 * los colores en columnas iguales, de modo que dos escalas quedan alineadas.
 */
export function FranjaColores({ escalas, sinDato }: { escalas: ClaveEscala[]; sinDato: boolean }) {
  if (!escalas.length) return null;
  return (
    <section data-guia="leyenda" aria-label="Tabla de colores" className="grid gap-x-4 gap-y-2 border-b border-stone-200 bg-stone-50 px-4 py-2 text-xs text-stone-800 lg:col-span-2 lg:grid-cols-[13rem_minmax(0,1fr)]">
      {escalas.map((k, i) => {
        const pasos = [...ESCALAS[k].pasos, ...(sinDato && i === 0 ? [{ fondo: SIN_DATO, nombre: "Sin dato" }] : [])];
        const ancha = pasos.some((p) => partes(p.nombre).some((x) => x.length > LARGA));
        return (
          <Fragment key={k}>
            <h3 className="flex items-start gap-1.5 font-semibold text-stone-900" title={ESCALAS[k].mide}>
              <Palette className={`h-4 w-4 flex-none text-cdmb-600 ${i ? "invisible" : ""}`} aria-hidden />
              {ESCALAS[k].nombre}
            </h3>
            <ul className={`grid gap-x-1 gap-y-1.5 ${ancha ? "grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]"}`}>
              {pasos.map((p) => {
                const [rango, resto] = partes(p.nombre);
                return (
                  <li key={p.nombre} className="leading-tight">
                    <span className="mb-0.5 block h-2 rounded-sm border border-stone-300 [print-color-adjust:exact]" style={{ backgroundColor: p.fondo }} aria-hidden />
                    <span className={resto ? "font-semibold text-stone-900" : undefined}>{rango}</span>
                    {resto && <span className="block">{resto}</span>}
                  </li>
                );
              })}
            </ul>
          </Fragment>
        );
      })}
    </section>
  );
}
