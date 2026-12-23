"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Rotulo } from "@/components/red-monitoreo/iconos";

const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** `nota` va en gris después del nombre: los años con datos, por ejemplo. */
type Opcion = { id: string; nombre: string; municipio: string | null; nota?: string };

/** Una, varias o todas las estaciones. Sin marcas, o con todas, no se envía ninguna: la consulta las incluye todas. */
export function SelectorEstaciones({ opciones, elegidas, titulo = "Estaciones", todos = "Todas" }: { opciones: Opcion[]; elegidas: string[]; titulo?: string; todos?: string }) {
  const [marcadas, setMarcadas] = useState(() => new Set(elegidas));
  const [texto, setTexto] = useState("");
  const [municipio, setMunicipio] = useState("");
  const municipios = [...new Set(opciones.flatMap((o) => o.municipio ?? []))].sort((a, b) => a.localeCompare(b, "es"));
  const lugar = new Map(opciones.map((o, i) => [o.id, i + 1]));
  const visibles = opciones.filter((o) => plano(o.nombre).includes(plano(texto)) && (!municipio || o.municipio === municipio));
  const todas = marcadas.size === 0 || marcadas.size === opciones.length;
  const cambiar = (ids: string[], marcar: boolean) => {
    const s = new Set(marcadas);
    for (const id of ids) {
      if (marcar) s.add(id);
      else s.delete(id);
    }
    setMarcadas(s);
  };
  const campo = "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900";
  return (
    <div className="relative text-xs font-medium text-stone-600">
      <Rotulo>{titulo}</Rotulo>
      {!todas && [...marcadas].map((id) => <input key={id} type="hidden" name="estacion" value={id} />)}
      <details className="group mt-1">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900 [&::-webkit-details-marker]:hidden">
          <span className="truncate">{todas ? `${todos} (${opciones.length})` : marcadas.size === 1 ? opciones.find((o) => marcadas.has(o.id))?.nombre : `${marcadas.size} de ${opciones.length}`}</span>
          <ChevronDown className="h-4 w-4 flex-none text-stone-500 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="absolute left-0 z-30 mt-1 w-80 max-w-[85vw] space-y-2 rounded-md border border-stone-200 bg-white p-3 shadow-lg">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Buscar" aria-label={`Buscar en ${titulo.toLowerCase()}`} className={campo} />
          {municipios.length > 1 && (
            <select value={municipio} onChange={(e) => setMunicipio(e.target.value)} aria-label="Municipio" className={campo}>
              <option value="">Todos los municipios</option>
              {municipios.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          )}
          <div className="flex gap-4">
            <button type="button" onClick={() => cambiar(visibles.map((o) => o.id), true)} className="text-cdmb-700 hover:underline">
              Marcar toda la lista
            </button>
            <button type="button" onClick={() => setMarcadas(new Set())} className="text-cdmb-700 hover:underline">
              Quitar marcas
            </button>
          </div>
          <ul className="max-h-60 overflow-y-auto text-sm font-normal text-stone-800">
            {visibles.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded px-1 py-1 hover:bg-stone-50">
                  <input type="checkbox" checked={marcadas.has(o.id)} onChange={(e) => cambiar([o.id], e.target.checked)} className="mt-0.5" />
                  <span className="w-6 flex-none text-right tabular-nums text-stone-500">{lugar.get(o.id)}</span>
                  <span>
                    {o.nombre}
                    {o.nota && <span className="text-xs text-stone-500"> {o.nota}</span>}
                  </span>
                </label>
              </li>
            ))}
            {visibles.length === 0 && <li className="px-1 py-2 text-stone-500">Sin coincidencias.</li>}
          </ul>
        </div>
      </details>
    </div>
  );
}
