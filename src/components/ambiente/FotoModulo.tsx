"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { FOTOS_AMBIENTE, rutaFoto, type ModuloAmbiente } from "@/lib/ambiente";

/** Foto de cabecera del módulo, con recorrido lento, botón para detenerlo y crédito. */
export function FotoModulo({ modulo }: { modulo: ModuloAmbiente }) {
  const [quieta, setQuieta] = useState(false);
  const f = FOTOS_AMBIENTE[modulo];
  if (!f) return null;
  return (
    <figure className="mt-3">
      <div className="relative overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={rutaFoto(modulo)} alt={f.titulo} className="ambiente-recorre block h-44 w-full object-cover sm:h-72" style={quieta ? { animationPlayState: "paused" } : undefined} />
        <button type="button" onClick={() => setQuieta(!quieta)} aria-label={quieta ? "Mover la foto" : "Detener la foto"} className="absolute bottom-2 right-2 rounded-md border border-stone-300 bg-white p-1.5 text-stone-700 hover:bg-stone-50 motion-reduce:hidden">
          {quieta ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      <figcaption className="mt-1 text-xs text-stone-500">
        {f.titulo}. Foto:{" "}
        <a href={f.enlace} target="_blank" rel="noreferrer" className="underline">
          {f.autor}
        </a>
        {f.licencia && (
          <>
            ,{" "}
            <a href={f.licencia.url} target="_blank" rel="noreferrer" className="underline">
              {f.licencia.nombre}
            </a>
          </>
        )}
        .
      </figcaption>
    </figure>
  );
}
