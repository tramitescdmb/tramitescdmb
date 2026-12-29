"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { explicarParametro } from "@/lib/red-monitoreo-parametros";
import { useCobertura } from "@/components/red-monitoreo/Cobertura";
import { partir } from "@/components/red-monitoreo/Destacado";
import { Icono } from "@/components/red-monitoreo/iconos";

/** Va dentro del formulario de filtros: explica el parámetro elegido en la lista y cambia al elegir otro, antes de consultar. */
export function ExplicacionParametro({ red, parametro }: { red: Red; parametro: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const [leido, setCodigo] = useState(parametro);
  // Si el parámetro elegido se quedó sin datos en el periodo, la lista pasa a otro sin que haya un cambio a mano.
  const elegidos = useCobertura()?.elegidos;
  const codigo = elegidos?.length === 1 ? elegidos[0] : leido;
  useEffect(() => {
    const formulario = caja.current?.closest("form");
    const alCambiar = (e: Event) => {
      if (e.target instanceof HTMLSelectElement && e.target.name === "parametro") setCodigo(e.target.value);
    };
    formulario?.addEventListener("change", alCambiar);
    return () => formulario?.removeEventListener("change", alCambiar);
  }, []);
  const texto = explicarParametro(red, codigo);
  if (!texto) return null;
  const [frase, resto] = partir(texto);
  return (
    <div ref={caja} aria-live="polite" className="col-span-full flex gap-2 border-t border-stone-200 pt-2.5 text-[13px] leading-relaxed text-stone-600">
      <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-cdmb-50 text-cdmb-700">
        <Icono de={codigo} className="h-4 w-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4">
        <p>
          <strong className="font-semibold text-stone-900">{parametroDe(red, codigo)?.nombre}.</strong> <span className="italic text-stone-800">{frase}</span>
        </p>
        {resto && (
          <details className="group open:basis-full">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-cdmb-800 hover:underline [&::-webkit-details-marker]:hidden">
              Más sobre este parámetro
              <ChevronDown className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="mt-1">{resto}</p>
          </details>
        )}
      </div>
    </div>
  );
}
