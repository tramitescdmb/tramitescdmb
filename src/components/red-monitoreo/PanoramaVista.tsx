"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Maximize2, Minimize2, X } from "lucide-react";
import type { FilaMunicipio, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { Relieve } from "@/components/red-monitoreo/Relieve";
import { Icono } from "@/components/red-monitoreo/iconos";

export type DatoPanel = { icono: string; rotulo: string; valor: string; detalle: string; color?: { fondo: string; texto: string } };
type Props = {
  malla: { oeste: number; sur: number; paso: number; columnas: number; filas: number };
  nombres: string[];
  puntos: PuntoPanorama[];
  municipios: FilaMunicipio[];
  /** Cifras de la jurisdicción (clave vacía) y de cada municipio. */
  cifras: Record<string, DatoPanel[]>;
  subtitulos: Record<string, string>;
};

/** El relieve con sus vistas y, al lado, las cifras de la jurisdicción o del municipio que se toque. */
export function PanoramaVista({ malla, nombres, puntos, municipios, cifras, subtitulos }: Props) {
  const [vista, setVista] = useState<ClaveVista>("relieve");
  const [elegido, setElegido] = useState<string | null>(null);
  const [capas, setCapas] = useState({ agua: true, aire: true });
  const [completa, setCompleta] = useState(false);
  const marco = useRef<HTMLElement>(null);
  const v = VISTAS_RELIEVE[vista];
  const colores = useMemo(() => (v.de ? Object.fromEntries(municipios.map((f) => [f.municipio, v.de!(f)?.fondo ?? null])) : null), [v, municipios]);
  const sinDato = v.de !== null && municipios.some((f) => v.de!(f) === null);

  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marco.current);
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : marco.current?.requestFullscreen());

  return (
    <section ref={marco} className={`grid overflow-hidden border border-stone-200 bg-white lg:grid-cols-[minmax(0,1fr)_21rem] ${completa ? "h-screen" : "rounded-md"} print:hidden`}>
      <div className="relative min-w-0 bg-[#f3f7f4]">
        <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2">
          <div role="group" aria-label="Color del relieve" className="flex flex-wrap gap-1 rounded-md border border-stone-200 bg-white p-1">
            {(Object.keys(VISTAS_RELIEVE) as ClaveVista[]).map((k) => (
              <button key={k} type="button" aria-pressed={k === vista} onClick={() => setVista(k)} className={`rounded px-2.5 py-1.5 text-xs font-medium ${k === vista ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
                {VISTAS_RELIEVE[k].nombre}
              </button>
            ))}
          </div>
          <button type="button" onClick={alternar} className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50">
            {completa ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
            {completa ? "Salir" : "Pantalla completa"}
          </button>
        </div>
        <Relieve malla={malla} nombres={nombres} puntos={puntos} colores={colores} elegido={elegido} alElegir={setElegido} capas={capas} girar={completa && !elegido} className={completa ? "h-full" : "h-[38rem]"} />
        <div className="absolute bottom-3 left-3 z-10 max-w-[17rem] rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
          <p className="font-semibold text-stone-900">{v.mide}</p>
          {v.leyenda.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {[...v.leyenda, ...(sinDato ? [{ fondo: "#dedbd2", nombre: "Sin dato" }] : [])].map((p) => (
                <li key={p.nombre} className="flex items-center gap-1.5">
                  <span className="h-3 w-3 flex-none rounded-sm" style={{ backgroundColor: p.fondo }} aria-hidden />
                  {p.nombre}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 space-y-1 border-t border-stone-200 pt-2">
            {([["aire", "Estaciones de calidad del aire, color del ICA"], ["agua", "Puntos de agua, color del ICA7"]] as const).map(([k, rotulo]) => (
              <label key={k} className="flex cursor-pointer items-start gap-1.5">
                <input type="checkbox" checked={capas[k]} onChange={(e) => setCapas({ ...capas, [k]: e.target.checked })} className="mt-0.5 accent-cdmb-600" />
                {rotulo}
              </label>
            ))}
          </div>
        </div>
      </div>

      <aside className="flex flex-col border-t border-stone-200 lg:border-l lg:border-t-0" aria-live="polite">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3">
          <div>
            <h2 className="text-lg font-semibold leading-tight text-stone-900">{elegido ?? "Toda la jurisdicción"}</h2>
            <p className="mt-0.5 text-xs text-stone-600">{subtitulos[elegido ?? ""]}</p>
          </div>
          {elegido && (
            <button type="button" onClick={() => setElegido(null)} aria-label="Volver a toda la jurisdicción" title="Volver a toda la jurisdicción" className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <label className="border-b border-stone-200 px-4 py-2 text-xs font-medium text-stone-600">
          Municipio
          <select value={elegido ?? ""} onChange={(e) => setElegido(e.target.value || null)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm font-normal text-stone-900">
            <option value="">Toda la jurisdicción</option>
            {nombres.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <dl className="flex-1 divide-y divide-stone-100">
          {(cifras[elegido ?? ""] ?? []).map((d) => (
            <div key={d.rotulo} className="flex items-stretch gap-3 px-4 py-3">
              <span className="w-1.5 flex-none rounded-full" style={{ backgroundColor: d.color?.fondo ?? "#d6d3c9" }} aria-hidden />
              <div className="min-w-0 flex-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                  <Icono de={d.icono} className="h-4 w-4 text-cdmb-600" />
                  {d.rotulo}
                </dt>
                <dd className="mt-0.5 text-2xl font-semibold leading-tight tabular-nums text-stone-900">{d.valor}</dd>
                <dd className="text-xs leading-snug text-stone-600">{d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>
        <div className="border-t border-stone-200 p-3">
          {elegido ? (
            <Link prefetch={false} href={`/red-monitoreo/municipio?nombre=${encodeURIComponent(elegido)}`} className="flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
              Ficha ambiental de {elegido}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <Link prefetch={false} href="/red-monitoreo/municipio" className="flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
              Ficha ambiental de la jurisdicción
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>
      </aside>
    </section>
  );
}
