"use client";

import { useEffect, useRef, useState } from "react";
import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { explicarParametro } from "@/lib/red-monitoreo-parametros";
import { partir } from "@/components/red-monitoreo/Destacado";
import { Icono } from "@/components/red-monitoreo/iconos";
import { LeerMas } from "@/components/red-monitoreo/LeerMas";

/** Va dentro del formulario de filtros: explica el parámetro elegido en la lista y cambia al elegir otro, antes de consultar. */
export function ExplicacionParametro({ red, parametro }: { red: Red; parametro: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const [codigo, setCodigo] = useState(parametro);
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
    <div ref={caja} aria-live="polite" className="col-span-full flex gap-2.5 border-t border-stone-200 pt-3 text-sm leading-relaxed text-stone-600">
      <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-cdmb-50 text-cdmb-700">
        <Icono de={codigo} className="h-4 w-4" />
      </span>
      <p className="min-w-0">
        <strong className="font-semibold text-stone-900">{parametroDe(red, codigo)?.nombre}.</strong> <span className="italic text-stone-800">{frase}</span>{" "}
        {resto && <LeerMas>{resto}</LeerMas>}
      </p>
    </div>
  );
}
