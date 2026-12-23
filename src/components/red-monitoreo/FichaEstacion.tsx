"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Layer, Popup } from "leaflet";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import type { FichaEstacion } from "@/lib/red-monitoreo-ficha-estacion";
import { SerieMini } from "@/components/red-monitoreo/SerieMini";

/** La cifra que el mapa dibuja en el punto: qué es, cuánto y su categoría. */
export type CifraMapa = { rotulo: string; texto: string; categoria?: { nombre: string; fondo: string; texto: string } };
export type PuntoFicha = { id: string; nombre: string; href: string; parametro?: string; cifra?: CifraMapa };

const pedidas = new Map<string, Promise<FichaEstacion>>();

function pedir(id: string, parametro?: string): Promise<FichaEstacion> {
  const direccion = `/api/red-monitoreo/estacion?${new URLSearchParams({ id, ...(parametro && { parametro }) })}`;
  const previa = pedidas.get(direccion);
  if (previa) return previa;
  const nueva = fetch(direccion).then((r) => (r.ok ? (r.json() as Promise<FichaEstacion>) : Promise.reject(new Error(String(r.status)))));
  pedidas.set(direccion, nueva);
  // Un error no se guarda: al volver a tocar la estación se pide de nuevo.
  nueva.catch(() => pedidas.delete(direccion));
  return nueva;
}

/** Último dato de cada parámetro, ubicación y registro de una estación. Con `grafica`, también sus últimos valores. */
export function DatosEstacion({ id, parametro, grafica = false, alCargar }: { id: string; parametro?: string; grafica?: boolean; alCargar?: () => void }) {
  const [estado, setEstado] = useState<{ id: string; ficha: FichaEstacion | null } | null>(null);
  useEffect(() => {
    let vigente = true;
    pedir(id, parametro)
      .catch(() => null)
      .then((ficha) => vigente && setEstado({ id, ficha }));
    return () => void (vigente = false);
  }, [id, parametro]);
  const cargada = estado?.id === id;
  useEffect(() => {
    if (cargada) alCargar?.();
  }, [cargada, alCargar]);

  if (!cargada) return <div className="mt-2 text-xs text-stone-500">Cargando los datos de la estación</div>;
  const f = estado.ficha;
  if (!f) return <div className="mt-2 text-xs text-stone-600">No se pudieron cargar los datos. Cierre la ficha y ábrala de nuevo.</div>;
  return (
    <>
      {f.fecha && (
        <table className="!m-0 !mt-2 w-full border-t border-stone-200 text-xs">
          <caption className="pb-1 pt-2 text-left font-medium text-stone-900">Último dato, {fechaTexto(f.fecha)}</caption>
          <tbody>
            {f.filas.map((x) => (
              <tr key={x.codigo} className="border-t border-stone-100">
                <th scope="row" className="w-full py-1 pr-2 text-left font-normal text-stone-800">
                  {x.nombre}
                  {(x.nota || x.fecha !== f.fecha) && <span className="block text-[11px] leading-tight text-stone-500">{[x.nota, x.fecha !== f.fecha && fechaTexto(x.fecha)].filter(Boolean).join(". ")}</span>}
                </th>
                <td className="whitespace-nowrap py-1 text-right align-top tabular-nums text-stone-900">
                  <span className={x.categoria ? "inline-block rounded px-1.5 py-0.5 font-medium" : "font-medium"} style={x.categoria ? { backgroundColor: x.categoria.fondo, color: x.categoria.texto } : undefined}>
                    {x.valor}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {grafica && <SerieMini serie={f.serie} titulo={f.tituloSerie} techo={parametro === "ICA7" || (!parametro && f.filas[0]?.codigo === "ICA7") ? 1 : 0} />}
      <dl className="mb-0 mt-2 space-y-0.5 border-t border-stone-200 pt-2 text-xs">
        {[...f.lugar, ["Registro", f.registro] as const].map(([k, v]) => (
          <div key={k}>
            <dt className="inline text-stone-500">{k}: </dt>
            <dd className="ml-0 inline text-stone-900">{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function FichaEmergente({ punto: p, ajustar }: { punto: PuntoFicha; ajustar: () => void }) {
  return (
    <article aria-label={p.nombre} className="font-sans text-xs leading-snug">
      <h3 className="pr-4 text-sm font-semibold text-stone-900">{p.nombre}</h3>
      {p.cifra && (
        <>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="text-xl font-semibold leading-none tabular-nums text-stone-900">{p.cifra.texto}</span>
            {p.cifra.categoria && (
              <span className="rounded px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: p.cifra.categoria.fondo, color: p.cifra.categoria.texto }}>
                {p.cifra.categoria.nombre}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-stone-500">{p.cifra.rotulo}</div>
        </>
      )}
      <DatosEstacion id={p.id} parametro={p.parametro} grafica alCargar={ajustar} />
      <Link prefetch={false} href={p.href} className="mt-2 inline-block font-medium !text-cdmb-700 hover:underline">
        Abrir en Consulta de datos
      </Link>
    </article>
  );
}

/** Ficha que se abre al tocar una estación en un mapa. `unir` la asocia al símbolo; `ficha` va en el componente del mapa. */
export function useFichaEstacion() {
  const [abierta, setAbierta] = useState<{ punto: PuntoFicha; nodo: HTMLElement; ajustar: () => void } | null>(null);
  const unir = useCallback((capa: Layer, punto: PuntoFicha, ancho: number) => {
    const nodo = document.createElement("div");
    const lado = Math.min(340, ancho - 70);
    capa
      .bindPopup(nodo, { minWidth: lado, maxWidth: lado, maxHeight: 350, autoPanPadding: [12, 12] })
      .on("popupopen", (e: { popup: Popup }) => {
        capa.closeTooltip();
        setAbierta({ punto, nodo, ajustar: () => e.popup.update() });
      })
      .on("popupclose", () => setAbierta((a) => (a?.nodo === nodo ? null : a)));
  }, []);
  return { unir, ficha: abierta && createPortal(<FichaEmergente punto={abierta.punto} ajustar={abierta.ajustar} />, abierta.nodo) };
}
