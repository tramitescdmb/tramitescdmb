"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";

type Lugar = { id: string; ruta: string };

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

/** Elige un lugar del armario de archivo escribiendo parte de su camino («estante 3», «caja 12»). Envía su identificador en `name`. */
export function SelectorUbicacion({ name = "ubicacionId", inicial }: { name?: string; inicial?: Lugar | null }) {
  const [elegido, setElegido] = useState<Lugar | null>(inicial ?? null);
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Lugar[]>([]);
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/sgdea/ubicaciones?q=${encodeURIComponent(texto)}`);
        const j = (await r.json()) as { ubicaciones?: Lugar[] };
        setLista(j.ubicaciones ?? []);
      } catch {
        setLista([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [texto, abierto]);

  useEffect(() => {
    const cerrar = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  return (
    <div ref={raiz} className="relative">
      <input type="hidden" name={name} value={elegido?.id ?? ""} />
      {elegido ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-800">
          <span className="flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0 text-cdmb-600" aria-hidden /> <span className="truncate">{elegido.ruta}</span></span>
          <button type="button" onClick={() => setElegido(null)} aria-label="Quitar el lugar elegido" className="text-stone-500 hover:text-stone-800"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      ) : (
        <>
          <input
            value={texto}
            onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
            onFocus={() => setAbierto(true)}
            placeholder="Buscar lugar: sede, estante, caja…"
            className={CAMPO}
            autoComplete="off"
          />
          {abierto && (
            <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-md border border-stone-200 bg-white text-sm shadow-soft-lg">
              {lista.length === 0 && <li className="px-3 py-2 text-stone-500">Sin lugares. Se crean en Administración → Armario de archivo.</li>}
              {lista.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => { setElegido(l); setAbierto(false); setTexto(""); }} className="block w-full px-3 py-2 text-left hover:bg-stone-50">{l.ruta}</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
