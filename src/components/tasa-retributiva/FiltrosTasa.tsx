"use client";

import { useRef } from "react";
import { Search } from "lucide-react";

const CAMPO = "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-cdmb-400 focus:outline-none focus:ring-2 focus:ring-cdmb-200";

export function FiltrosTasa({
  ruta,
  anio,
  anios,
  municipio,
  municipios,
  buscar,
}: {
  ruta: string;
  anio: number;
  anios: number[];
  municipio: string;
  municipios: { valor: string; etiqueta: string }[];
  /** Texto buscado; sin definir, la pantalla no tiene buscador. */
  buscar?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const enviar = () => form.current?.requestSubmit();
  return (
    <form ref={form} action={ruta} method="get" className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white px-4 py-3 print:hidden">
      {buscar !== undefined && (
        <label className="min-w-[14rem] flex-1">
          <span className="mb-1 block text-xs font-medium text-stone-600">Usuario</span>
          <input type="search" name="q" defaultValue={buscar} placeholder="Nombre, cédula o NIT" className={`${CAMPO} w-full`} />
        </label>
      )}
      <label>
        <span className="mb-1 block text-xs font-medium text-stone-600">Año</span>
        <select name="anio" defaultValue={anio} onChange={enviar} className={CAMPO}>
          {anios.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="mb-1 block text-xs font-medium text-stone-600">Municipio</span>
        <select key={municipio} name="municipio" defaultValue={municipio} onChange={enviar} className={CAMPO}>
          <option value="">Toda la jurisdicción</option>
          {municipios.map((m) => (
            <option key={m.valor} value={m.valor}>{m.etiqueta}</option>
          ))}
        </select>
      </label>
      {buscar !== undefined && (
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
          <Search className="h-4 w-4" aria-hidden />
          Buscar
        </button>
      )}
      <noscript>
        <button type="submit" className="rounded-md border border-stone-300 px-3 py-2 text-sm">Aplicar</button>
      </noscript>
    </form>
  );
}
