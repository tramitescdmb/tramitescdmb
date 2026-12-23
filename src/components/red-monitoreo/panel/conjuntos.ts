"use client";

import { useEffect, useState } from "react";
import type { Rango } from "@/lib/red-monitoreo";
import type { Conjunto } from "@/lib/red-monitoreo-panel";

/** Lo que falta por llegar es `undefined`; si no se pudo leer, null. */
export type Leido = Conjunto | null | undefined;

export const consultaDe = (p: { red: string; codigo: string }, r: Rango, { categorias, porDia }: { categorias?: boolean; porDia?: boolean } = {}) =>
  new URLSearchParams({ red: p.red, parametro: p.codigo, ...r, ...(porDia ? { dias: "1" } : categorias && { categorias: "1" }) }).toString();

const pedidos = new Map<string, Promise<Conjunto>>();

/** Las piezas que usan los mismos datos comparten una sola consulta. */
function pedir(consulta: string): Promise<Conjunto> {
  const previo = pedidos.get(consulta);
  if (previo) return previo;
  const nuevo = fetch(`/api/red-monitoreo/mis-informes/datos?${consulta}`).then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? (r.json() as Promise<Conjunto>) : Promise.reject(new Error(String(r.status)))));
  pedidos.set(consulta, nuevo);
  // Un error no se guarda: al cambiar el periodo o volver a abrir se pide de nuevo.
  nuevo.catch(() => pedidos.delete(consulta));
  return nuevo;
}

/** Termina cuando llega todo lo pedido, para imprimir o descargar completo. */
export const esperarConjuntos = () => Promise.allSettled(pedidos.values());

export function useConjuntos(consultas: (string | null)[]): Leido[] {
  const [leidos, setLeidos] = useState<Record<string, Conjunto | null>>({});
  const clave = consultas.filter((c) => c !== null).join(" ");
  useEffect(() => {
    let vigente = true;
    for (const c of clave ? clave.split(" ") : []) {
      pedir(c)
        .catch(() => null)
        .then((x) => vigente && setLeidos((l) => (l[c] === x ? l : { ...l, [c]: x })));
    }
    return () => void (vigente = false);
  }, [clave]);
  return consultas.map((c) => (c === null ? null : leidos[c]));
}
