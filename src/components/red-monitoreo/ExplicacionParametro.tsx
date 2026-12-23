"use client";

import { useEffect, useRef, useState } from "react";
import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { explicarParametro } from "@/lib/red-monitoreo-parametros";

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
  return (
    <div ref={caja} aria-live="polite" className="col-span-full border-t border-stone-200 pt-3 text-sm leading-relaxed text-stone-700">
      <strong className="font-semibold text-stone-900">{parametroDe(red, codigo)?.nombre}.</strong> {texto}
    </div>
  );
}
