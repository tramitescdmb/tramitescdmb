"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Layer, Map as LeafletMap, Popup } from "leaflet";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import type { FichaEstacion } from "@/lib/red-monitoreo-ficha-estacion";
import { Icono } from "@/components/red-monitoreo/iconos";
import { SerieMini } from "@/components/red-monitoreo/SerieMini";

/** La cifra que el mapa dibuja en el punto: qué es, cuánto y su categoría. */
export type CifraMapa = { rotulo: string; texto: string; categoria?: { nombre: string; fondo: string; texto: string } };
export type PuntoFicha = { id: string; nombre: string; href: string; parametro?: string; cifra?: CifraMapa };

/** Desde este ancho la ficha del mapa cabe completa, en columnas. En un mapa más angosto los datos van debajo de él. */
const ANCHO_COLUMNAS = 600;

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

/** Último dato de cada parámetro, gráfica, ubicación y registro de una estación, en columnas para que se vean sin desplazamiento. `grafica` reemplaza a la de los últimos valores. */
export function DatosEstacion({ id, parametro, grafica, alCargar, children }: { id: string; parametro?: string; grafica?: ReactNode; alCargar?: () => void; children?: ReactNode }) {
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
        <>
          <h4 className="mb-1.5 mt-2.5 border-t border-stone-200 pt-2 text-xs font-medium text-stone-900">Último dato, {fechaTexto(f.fecha)}</h4>
          <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-1.5">
            {f.filas.map((x) => (
              <div key={x.codigo} className="flex flex-col rounded border border-l-4 border-stone-200 px-2 py-1" style={x.categoria ? { borderLeftColor: x.categoria.fondo } : undefined}>
                <dt className="flex items-start gap-1 text-[11px] leading-tight text-stone-600">
                  <Icono de={x.codigo} className="h-3 w-3 text-cdmb-600" />
                  {x.nombre}
                </dt>
                <dd className="ml-0 pt-0.5">
                  <span className="block text-sm font-semibold tabular-nums leading-tight text-stone-900">{x.valor}</span>
                  {(x.nota || x.fecha !== f.fecha) && <span className="block text-[11px] leading-tight text-stone-500">{[x.nota, x.fecha !== f.fecha && fechaTexto(x.fecha)].filter(Boolean).join(". ")}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] items-start gap-x-5 border-t border-stone-200">
        {grafica ?? (f.serie.length > 1 && <SerieMini serie={f.serie} titulo={f.tituloSerie} techo={parametro === "ICA7" || (!parametro && f.filas[0]?.codigo === "ICA7") ? 1 : 0} />)}
        <dl className="mb-0 mt-3 space-y-0.5 text-xs">
          {[...f.lugar, ["Registro", f.registro] as const].map(([k, v]) => (
            <div key={k}>
              <dt className="inline text-stone-500">{k}: </dt>
              <dd className="ml-0 inline text-stone-900">{v}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </>
  );
}

const EnlaceConsulta = ({ href }: { href: string }) => (
  <Link prefetch={false} href={href} className="whitespace-nowrap text-xs font-medium !text-cdmb-700 hover:underline">
    Abrir en Consulta de datos
  </Link>
);

function FichaEmergente({ punto: p, completa, ajustar }: { punto: PuntoFicha; completa: boolean; ajustar: () => void }) {
  return (
    <article aria-label={p.nombre} className="font-sans text-xs leading-snug">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 pr-4">
        <h3 className="text-sm font-semibold text-stone-900">{p.nombre}</h3>
        {completa && <EnlaceConsulta href={p.href} />}
      </div>
      {p.cifra && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-xl font-semibold leading-none tabular-nums text-stone-900">{p.cifra.texto}</span>
          {p.cifra.categoria && (
            <span className="rounded px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: p.cifra.categoria.fondo, color: p.cifra.categoria.texto }}>
              {p.cifra.categoria.nombre}
            </span>
          )}
          <span className="text-xs text-stone-500">{p.cifra.rotulo}</span>
        </div>
      )}
      {completa ? <DatosEstacion id={p.id} parametro={p.parametro} alCargar={ajustar} /> : <div className="mt-1.5 text-xs text-stone-600">Los datos de la estación están debajo del mapa.</div>}
    </article>
  );
}

const mapaDe = (popup: Popup) => (popup as unknown as { _map?: LeafletMap })._map;

/** El mapa crece mientras una ficha no quepa en él, para que se lea completa. */
function agrandar(popup: Popup) {
  const mapa = mapaDe(popup);
  const alto = (popup.getElement()?.offsetHeight ?? 0) + 60;
  if (mapa && mapa.getContainer().clientHeight < alto) {
    mapa.getContainer().style.height = `${alto}px`;
    mapa.invalidateSize({ animate: false });
  }
  popup.update();
}

/** Ficha que se abre al tocar una estación en un mapa. `unir` la asocia al símbolo; `ficha` va en el componente del mapa, después de él. */
export function useFichaEstacion() {
  const [abierta, setAbierta] = useState<{ punto: PuntoFicha; nodo: HTMLElement; completa: boolean; ajustar: () => void } | null>(null);
  const unir = useCallback((capa: Layer, punto: PuntoFicha, ancho: number) => {
    const nodo = document.createElement("div");
    const completa = ancho >= ANCHO_COLUMNAS;
    const lado = Math.min(completa ? 900 : 260, ancho - 60);
    capa
      .bindPopup(nodo, { minWidth: lado, maxWidth: lado, autoPanPadding: [12, 12] })
      .on("popupopen", (e: { popup: Popup }) => {
        capa.closeTooltip();
        const caja = mapaDe(e.popup)?.getContainer();
        if (caja) caja.dataset.ficha = punto.id;
        setAbierta({ punto, nodo, completa, ajustar: () => agrandar(e.popup) });
      })
      .on("popupclose", (e: { popup: Popup }) => {
        setAbierta((a) => (a?.nodo === nodo ? null : a));
        const mapa = mapaDe(e.popup);
        if (!mapa) return;
        const caja = mapa.getContainer();
        if (caja.dataset.ficha === punto.id) delete caja.dataset.ficha;
        // Si lo que sigue es la ficha de otro punto, el alto se conserva.
        requestAnimationFrame(() => {
          if (!caja.isConnected || caja.dataset.ficha || !caja.style.height) return;
          caja.style.height = "";
          mapa.invalidateSize();
        });
      });
  }, []);
  const ficha = abierta && (
    <>
      {createPortal(<FichaEmergente punto={abierta.punto} completa={abierta.completa} ajustar={abierta.ajustar} />, abierta.nodo)}
      {!abierta.completa && (
        <section aria-label={`Datos de ${abierta.punto.nombre}`} className="mt-3 rounded-lg border border-stone-200 bg-white p-3">
          <h3 className="text-sm font-semibold text-stone-900">{abierta.punto.nombre}</h3>
          <EnlaceConsulta href={abierta.punto.href} />
          <DatosEstacion id={abierta.punto.id} parametro={abierta.punto.parametro} />
        </section>
      )}
    </>
  );
  return { unir, ficha };
}
