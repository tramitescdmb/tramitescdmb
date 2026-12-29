"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

const TAMANO = 4;

/** Muchas gráficas iguales: cuatro a la vez, con botones para seguir y una lista para ir a una. Impresas salen las primeras. */
export function PorPartes({ rotulo, partes, impresas }: { /** Lo que se elige en la lista, como «Estación». */ rotulo: string; partes: { nombre: string; contenido: ReactNode }[]; impresas: number }) {
  const [pedido, setPedido] = useState(0);
  const inicio = pedido < partes.length ? pedido : 0;
  const fin = Math.min(inicio + TAMANO, partes.length);
  const boton = "inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-cdmb-700 hover:bg-cdmb-50 disabled:pointer-events-none disabled:text-stone-400";
  return (
    <div className="space-y-4">
      {partes.length > TAMANO && (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-stone-200 bg-white p-3 print:hidden">
          <label className="min-w-0 flex-1 basis-60 text-xs font-medium text-stone-600">
            {rotulo}
            <select value={inicio} onChange={(e) => setPedido(Number(e.target.value))} className="mt-1 block w-full max-w-md rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900">
              {partes.map((p, i) => <option key={p.nombre} value={i}>{p.nombre}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm tabular-nums text-stone-700" aria-live="polite">{inicio + 1} a {fin} de {partes.length}</span>
            <button type="button" disabled={inicio === 0} onClick={() => setPedido(Math.max(0, inicio - TAMANO))} className={boton}><ArrowLeft className="h-4 w-4" aria-hidden />Anteriores</button>
            <button type="button" disabled={fin === partes.length} onClick={() => setPedido(fin)} className={boton}>Siguientes<ArrowRight className="h-4 w-4" aria-hidden /></button>
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        {partes.map((p, i) => {
          const visible = i >= inicio && i < fin;
          if (!visible && i >= impresas) return null;
          return <div key={p.nombre} className={`${visible ? "" : "hidden"} ${partes.length === 1 ? "md:col-span-2" : ""} ${i < impresas ? "print:block" : "print:hidden"}`}>{p.contenido}</div>;
        })}
      </div>
    </div>
  );
}
