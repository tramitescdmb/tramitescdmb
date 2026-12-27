"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import type { Rango, Red } from "@/lib/red-monitoreo";

/**
 * El periodo se escoge primero: estaciones, corrientes y parámetros sin datos en esas fechas quedan en gris y no se
 * pueden elegir. Envuelve el formulario de filtros; las fechas, los selectores y el botón se avisan por aquí.
 */
type Cobertura = {
  /** ¿La estación tiene datos en el periodo de alguno de los parámetros elegidos? */
  hay: (estacionId: string) => boolean;
  /** ¿Alguna de esas estaciones, o de todas, tiene datos del parámetro en el periodo? */
  hayParametro: (parametro: string, estaciones?: string[]) => boolean;
  /** Ninguna estación tiene datos de lo elegido: no hay qué consultar. */
  vacio: boolean;
  elegidos: string[] | null;
  elegir: (parametros: string[]) => void;
  periodo: (rango: Rango) => void;
};

const Contexto = createContext<Cobertura | null>(null);

export const useCobertura = () => useContext(Contexto);

export function CoberturaPeriodo({ red, inicial, periodo, parametros, children }: { red: Red; /** Parejas «estación|parámetro» con datos en `periodo`. */ inicial: string[]; periodo: Rango; /** Parámetros que cuentan; null, cualquiera. */ parametros: string[] | null; children: ReactNode }) {
  const [rango, setRango] = useState(periodo);
  const [claves, setClaves] = useState<string[] | null>(inicial);
  const [elegidos, elegir] = useState(parametros);
  const cargado = useRef(`${periodo.desde}|${periodo.hasta}`);

  useEffect(() => {
    const clave = `${rango.desde}|${rango.hasta}`;
    if (clave === cargado.current) return;
    const control = new AbortController();
    const espera = setTimeout(async () => {
      const con = await fetch(`/api/red-monitoreo/cobertura?${new URLSearchParams({ red, desde: rango.desde, hasta: rango.hasta })}`, { signal: control.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((r: { con: string[] } | null) => r?.con ?? null)
        .catch(() => null);
      if (control.signal.aborted) return;
      // Sin respuesta no se bloquea nada: la consulta dirá si no hay datos.
      cargado.current = con ? clave : "";
      setClaves(con);
    }, 250);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [red, rango]);

  const porEstacion = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const clave of claves ?? []) {
      const corte = clave.lastIndexOf("|");
      const id = clave.slice(0, corte);
      m.set(id, (m.get(id) ?? new Set()).add(clave.slice(corte + 1)));
    }
    return m;
  }, [claves]);

  const valor = useMemo<Cobertura>(() => {
    const hay = (id: string) => claves === null || (porEstacion.has(id) && (!elegidos || elegidos.some((p) => porEstacion.get(id)!.has(p))));
    return {
      hay,
      hayParametro: (p, estaciones) => claves === null || (estaciones ?? [...porEstacion.keys()]).some((id) => porEstacion.get(id)?.has(p)),
      vacio: claves !== null && ![...porEstacion.keys()].some(hay),
      elegidos,
      elegir,
      periodo: setRango,
    };
  }, [claves, porEstacion, elegidos]);

  return <Contexto value={valor}>{children}</Contexto>;
}

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";

/** `parametros` si la opción escoge qué se mide; `estaciones` si escoge dónde; ninguno si siempre se puede elegir. */
export type OpcionConDatos = { valor: string; nombre: string; parametros?: string[]; estaciones?: string[]; /** Muestra cuántas de esas estaciones tienen datos. */ contar?: boolean };

/** Lista de una sola elección. Lo que no tiene datos en el periodo queda deshabilitado; si era lo elegido, pasa a lo primero que sí tiene. */
export function SelectorConDatos({ name, rotulo, opciones, defecto }: { name: string; rotulo: string; opciones: OpcionConDatos[]; defecto: string }) {
  const cobertura = useCobertura();
  const [pedido, setPedido] = useState(defecto);
  const activa = (o: OpcionConDatos) => {
    if (!cobertura) return true;
    if (o.parametros) return o.parametros.some((p) => cobertura.hayParametro(p));
    return !o.estaciones || o.estaciones.some(cobertura.hay);
  };
  const elegida = opciones.find((o) => o.valor === pedido);
  const valor = elegida && activa(elegida) ? pedido : (opciones.find(activa)?.valor ?? pedido);
  const parametros = opciones.find((o) => o.valor === valor)?.parametros;
  const elegir = cobertura?.elegir;
  const clave = parametros?.join(",");

  useEffect(() => {
    if (clave) elegir?.(clave.split(","));
  }, [clave, elegir]);

  return (
    <label className="text-xs font-medium text-stone-600">
      <Rotulo>{rotulo}</Rotulo>
      <select name={name} value={valor} onChange={(e) => setPedido(e.target.value)} className={CAMPO}>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor} disabled={!activa(o)}>
            {o.nombre}
            {o.contar && cobertura && ` (${(o.estaciones ?? []).filter(cobertura.hay).length.toLocaleString("es-CO")} con datos)`}
            {!activa(o) && " (sin datos en el periodo)"}
          </option>
        ))}
      </select>
    </label>
  );
}

export function BotonConsultar({ children = "Consultar" }: { children?: string }) {
  const vacio = useCobertura()?.vacio ?? false;
  return (
    <>
      <button type="submit" disabled={vacio} className="inline-flex items-center justify-center gap-1.5 self-end rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:bg-stone-300">
        <Search className="h-4 w-4" aria-hidden />
        {children}
      </button>
      {vacio && (
        <p role="status" className="col-span-full w-full text-sm font-medium text-amber-800">
          No hay datos en ese periodo. Cambie las fechas.
        </p>
      )}
    </>
  );
}
