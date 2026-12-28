"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Maximize2, Minimize2, X } from "lucide-react";
import type { FilaMunicipio, Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import type { Recorridos } from "@/lib/red-monitoreo-recorridos";
import type { Rango } from "@/lib/red-monitoreo";
import { COLUMNA, SIN_DATO, VISTAS_RELIEVE, type ClaveEscala, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { cercanos, CLASES, interpretarCruce, ORDEN, porRevisar, type Permisos, type Radio } from "@/lib/red-monitoreo-cruce";
import { interpretarPunto } from "@/lib/red-monitoreo-interpretacion";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { paraCruce, PanoramaDetalle } from "@/components/red-monitoreo/PanoramaDetalle";
import { PanoramaTabla } from "@/components/red-monitoreo/PanoramaTabla";
import type { Paso } from "@/components/red-monitoreo/PasosCarga";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { zonasPorVisitar } from "@/lib/red-monitoreo-zonas";
import { PuntoCarga, PuntosCarga, ZonasPanel } from "@/components/red-monitoreo/PuntoCarga";
import { Relieve } from "@/components/red-monitoreo/Relieve";
import { TablaColores } from "@/components/red-monitoreo/TablaColores";
import { Icono } from "@/components/red-monitoreo/iconos";

export type DatoPanel = { icono: string; rotulo: string; valor: string; detalle: string; color?: { fondo: string; texto: string } };
type Props = {
  malla: { oeste: number; sur: number; paso: number; columnas: number; filas: number };
  nombres: string[];
  puntos: PuntoPanorama[];
  municipios: FilaMunicipio[];
  total: FilaMunicipio;
  /** Cifras de la jurisdicción (clave vacía) y de cada municipio. */
  cifras: Record<string, DatoPanel[]>;
  subtitulos: Record<string, string>;
  /** Qué quieren decir las cifras, por lugar y por vista. */
  interpretaciones: Record<string, Record<ClaveVista, string[]>>;
  /** Las fechas de lo que se ve, en palabras. */
  textoPeriodo: string;
  prioridades: Prioridad[];
  rangoAgua: Rango | null;
  rangoLluvia: Rango | null;
  lluviaPedida: boolean;
  rangoIncendios: Rango | null;
  /** Fórmulas y origen de los datos de cada vista. */
  sustentos: Partial<Record<ClaveVista, ReactNode>>;
  /** Con sesión iniciada se muestran las tablas y los campos. */
  interno: boolean;
  /** Trámites con resolución. Null para quien no puede consultar SINCA. */
  permisos: Permisos | null;
  /** Fechas elegidas, para llevarlas a la ficha y a Carga contaminante. */
  periodo: Rango | null;
  recorridos: Recorridos;
  /** Lo que pide la dirección al entrar. */
  inicio: { vista: ClaveVista; municipio: string | null; paso: Paso; rio?: string; parametro?: string };
  /** El selector del periodo. Va dentro del marco para que siga a la mano en pantalla completa. */
  children: ReactNode;
};

/** El relieve con sus vistas y, al lado, las cifras de la jurisdicción o del municipio que se toque. */
export function PanoramaVista({ malla, nombres, puntos, municipios, total, cifras, subtitulos, interpretaciones, textoPeriodo, prioridades, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios, sustentos, interno, permisos, periodo, recorridos, inicio, children }: Props) {
  const [vista, setVista] = useState<ClaveVista>(inicio.vista);
  const [elegido, setElegido] = useState<string | null>(inicio.municipio);
  const [paso, setPaso] = useState<Paso>(inicio.paso);
  const [tocado, setTocado] = useState<string | null>(null);
  const elegir = (m: string | null, p: PuntoPanorama | null = null) => {
    setElegido(m);
    setTocado(p?.id ?? null);
  };
  const [km, setKm] = useState<Radio>(2);
  const [capas, setCapas] = useState({ agua: true, aire: true });
  const [completa, setCompleta] = useState(false);
  const marco = useRef<HTMLElement>(null);
  const v = VISTAS_RELIEVE[vista];
  const colores = useMemo(() => (v.de ? Object.fromEntries(municipios.map((f) => [f.municipio, v.de!(f, { rangoIncendios })?.fondo ?? null])) : null), [v, municipios, rangoIncendios]);
  const enCarga = vista === "carga";
  // Al cambiar de periodo el punto conserva su selección, con las cifras nuevas.
  const punto = puntos.find((p) => p.id === tocado && (!enCarga || p.carga));
  const [cruce] = enCarga && permisos && punto ? paraCruce(punto) : [];
  const cerca = useMemo(() => (enCarga && permisos && punto ? porRevisar(cercanos(punto, permisos.permisos, km)) : null), [enCarga, permisos, punto, km]);
  const entorno = useMemo(() => (cerca && punto ? { punto, km, cerca } : null), [cerca, punto, km]);
  // Solo entran los puntos de la jurisdicción o del municipio elegido.
  const zonas = useMemo(() => zonasPorVisitar(enCarga ? puntos.filter((p) => (elegido ? p.municipio === elegido : p.municipio)).flatMap((p) => paraCruce(p).map((c) => ({ ...c, id: p.id, corriente: p.carga!.corriente, municipio: p.municipio, vereda: p.carga!.vereda }))) : []), [enCarga, puntos, elegido]);
  const abrir = (id: string) => {
    const p = puntos.find((x) => x.id === id);
    if (!p) return;
    elegir(p.municipio, p);
    marco.current?.scrollIntoView({ behavior: "smooth" });
  };
  const hayCarga = puntos.some((p) => p.carga);
  const escalas: ClaveEscala[] = [
    ...(enCarga && hayCarga ? (["columna"] as const) : []),
    ...(cerca ? (["tramites"] as const) : []),
    vista === "relieve" || cerca ? "altura" : vista,
    ...(!enCarga && capas.aire ? (["aire"] as const) : []),
    ...(!enCarga && capas.agua ? (["ica7"] as const) : []),
  ];
  const verPaso3 = () => {
    setPaso(3);
    requestAnimationFrame(() => document.getElementById("pasos")?.scrollIntoView({ behavior: "smooth" }));
  };
  const enlace = (ruta: string, q: Record<string, string | null>) => `/red-monitoreo/${ruta}?${new URLSearchParams(Object.entries({ ...q, ...periodo }).flatMap(([k, x]) => (x ? [[k, x]] : [])))}`;
  const sinDato = v.de !== null && municipios.some((f) => v.de!(f, { rangoIncendios }) === null);

  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marco.current);
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : marco.current?.requestFullscreen());

  return (
    <>
    <section ref={marco} className={`grid border border-stone-200 bg-white lg:grid-cols-[minmax(0,1fr)_21rem] ${completa ? "h-screen grid-rows-[auto_minmax(0,1fr)_auto]" : "rounded-md"} print:hidden`}>
      <div className="relative z-20 border-b border-stone-200 px-4 py-3 lg:col-span-2">{children}</div>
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
        <Relieve malla={malla} nombres={nombres} puntos={puntos} colores={cerca ? null : colores} elegido={elegido} alElegir={elegir} capas={capas} carga={enCarga} entorno={entorno} zonas={zonas} girar={completa && !elegido} className={completa ? "h-full" : "h-full min-h-[42rem]"} />
        <div className="absolute bottom-3 left-3 z-10 max-w-[18rem] rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
          {!cerca && <p className="font-semibold text-stone-900">{v.mide}</p>}
          {!cerca && v.leyenda.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {[...v.leyenda, ...(sinDato ? [{ fondo: SIN_DATO, nombre: "Sin dato" }] : [])].map((p) => (
                <li key={p.nombre} className="flex items-center gap-1.5">
                  <span className="h-3 w-3 flex-none rounded-sm" style={{ backgroundColor: p.fondo }} aria-hidden />
                  {p.nombre}
                </li>
              ))}
            </ul>
          )}
          {enCarga && (
            <div className={`space-y-1 ${cerca ? "" : "mt-2 border-t border-stone-200 pt-2"}`}>
              <p className="font-semibold text-stone-900">{hayCarga ? "Columna: kg/día de DBO5 en el punto" : "Ninguna muestra de estas fechas trae caudal"}</p>
              {hayCarga && [[COLUMNA.pasa, "Lleva más de la que admite"], [COLUMNA.cabe, "Lleva menos de la que admite"], [COLUMNA.sin, "Sin objetivo de calidad para DBO5"]].map(([color, texto]) => (
                <p key={texto} className="flex items-center gap-1.5"><span className="h-3.5 w-1.5 flex-none rounded-sm" style={{ backgroundColor: color }} aria-hidden />{texto}</p>
              ))}
              {permisos && hayCarga && !cerca && <p className="border-t border-stone-200 pt-1.5">Toque una columna para ver los trámites con resolución que tiene cerca.</p>}
              {!cerca && zonas.length > 0 && <p className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 flex-none rounded-full border-2 border-[#1c4a36]" aria-hidden />Zona por visitar, en orden de prioridad</p>}
              {cerca && (
                <>
                  <p className="border-t border-stone-200 pt-1.5 font-semibold text-stone-900">Trámites con resolución a {km} km o menos</p>
                  {ORDEN.map((c) => <p key={c} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[c].color }} aria-hidden />{CLASES[c].nombre}</p>)}
                </>
              )}
            </div>
          )}
          {!enCarga && <div className="mt-2 space-y-1 border-t border-stone-200 pt-2">
            {([["aire", "Estaciones de calidad del aire, color del ICA"], ["agua", "Puntos de agua, color del ICA7"]] as const).map(([k, rotulo]) => (
              <label key={k} className="flex cursor-pointer items-start gap-1.5">
                <input type="checkbox" checked={capas[k]} onChange={(e) => setCapas({ ...capas, [k]: e.target.checked })} className="mt-0.5 accent-cdmb-600" />
                {rotulo}
              </label>
            ))}
          </div>}
        </div>
      </div>

      <aside className="flex min-h-0 flex-col overflow-y-auto border-t border-stone-200 lg:border-l lg:border-t-0" aria-live="polite">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3">
          <div>
            <h2 className="text-lg font-semibold leading-tight text-stone-900">{elegido ?? "Toda la jurisdicción"}</h2>
            <p className="mt-0.5 text-xs text-stone-600">{subtitulos[elegido ?? ""]}</p>
          </div>
          {elegido && (
            <button type="button" onClick={() => elegir(null)} aria-label="Volver a toda la jurisdicción" title="Volver a toda la jurisdicción" className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <label className="border-b border-stone-200 px-4 py-2 text-xs font-medium text-stone-600">
          Municipio
          <select value={elegido ?? ""} onChange={(e) => elegir(e.target.value || null)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm font-normal text-stone-900">
            <option value="">Toda la jurisdicción</option>
            {nombres.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {enCarga && !punto && zonas.length > 0 && <ZonasPanel zonas={zonas} alElegir={abrir} alVerTodas={verPaso3} />}
        {permisos && enCarga && !punto && !zonas.length && <PuntosCarga puntos={puntos.filter((p) => !elegido || p.municipio === elegido)} alElegir={(p) => elegir(p.municipio, p)} />}
        {cerca && cruce ? <PuntoCarga punto={cruce} cerca={cerca} km={km} alCambiar={setKm} alVolver={() => elegir(elegido)} alVerTodos={verPaso3} volver={elegido ?? "la jurisdicción"} /> :
        <dl className="flex-1 divide-y divide-stone-100">
          {(cifras[elegido ?? ""] ?? []).map((d) => (
            <div key={d.rotulo} className="flex items-stretch gap-3 px-4 py-2.5">
              <span className="w-1.5 flex-none rounded-full" style={{ backgroundColor: d.color?.fondo ?? "#d6d3c9" }} aria-hidden />
              <div className="min-w-0 flex-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                  <Icono de={d.icono} className="h-4 w-4 text-cdmb-600" />
                  {d.rotulo}
                </dt>
                <dd className="mt-0.5 text-xl font-semibold leading-tight tabular-nums text-stone-900">{d.valor}</dd>
                <dd className="text-xs leading-snug text-stone-600">{d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>}
        <div className="space-y-2 border-t border-stone-200 p-3">
          <Link prefetch={false} href={enlace("municipio", { nombre: elegido })} className="flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
            Ficha ambiental de {elegido ?? "la jurisdicción"}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </aside>
      {!completa && <TablaColores titulo={`Tabla de colores: ${v.nombre.toLowerCase()}`} escalas={escalas} className="border-t border-stone-200 px-4 py-3 lg:col-span-2" />}
      <Interpretacion
        className="border-t border-stone-200 lg:col-span-2"
        sobre={`${punto ? (punto.nombre.includes(punto.codigo) ? punto.nombre : `${punto.codigo}, ${punto.nombre}`) : `${v.nombre.toLowerCase()} de ${elegido ?? "la jurisdicción"}`}, ${textoPeriodo}`}
        frases={punto ? [...interpretarPunto(punto, enCarga, periodo !== null), ...(cerca && cruce ? interpretarCruce(cruce, cerca, km) : [])] : (interpretaciones[elegido ?? ""]?.[vista] ?? [])}
      />
    </section>
    <PanoramaDetalle {...{ vista, elegido, municipios, puntos, prioridades, rangoAgua, rangoLluvia, rangoIncendios, periodo, interno, permisos }} punto={enCarga ? punto : undefined} radio={{ km, cambiar: setKm }} pasos={{ paso, cambiar: setPaso }} recorridos={recorridos} inicio={inicio} zonas={zonas} alVer={abrir} frasesCarga={interpretaciones[elegido ?? ""]?.carga ?? []} />
    <PanoramaTabla p={{ total, municipios, periodo, textoPeriodo, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios }} vista={vista} elegido={elegido} alElegir={elegir} />
    {sustentos[vista] && (
      <Plegado opcional titulo={vista === "relieve" ? "Sustento técnico: fórmula del índice de calidad del aire" : `Sustento técnico de ${v.nombre.toLowerCase()}: fórmulas, tablas y campos`}>
        {sustentos[vista]}
      </Plegado>
    )}
    </>
  );
}
