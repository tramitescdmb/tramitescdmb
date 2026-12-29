"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Map as Plano, Maximize2, Minimize2, Mountain, X } from "lucide-react";
import type { FilaMunicipio, Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import type { Recorridos } from "@/lib/red-monitoreo-recorridos";
import type { Rango } from "@/lib/red-monitoreo";
import { COLUMNA, CONSERVACION, SIN_DATO, VISTAS_RELIEVE, type ClaveEscala, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { cercanos, CLASES, contar, interpretarCruce, ORDEN, porRevisar, type Permisos, type Radio } from "@/lib/red-monitoreo-cruce";
import { aniosComparables, interpretarAvance, interpretarPuntoAvance, puntosDeAvance, type Avance } from "@/lib/red-monitoreo-avance";
import { concesionesDe, filasCaudal, interpretarCaudal, interpretarPuntoCaudal, NIVELES_CAUDAL, puntosDeCaudal, type PuntoCaudal as AforoPunto } from "@/lib/red-monitoreo-caudal";
import { fichaPunto, fichaPuntoZona, rotuloPuntoZona, type Ficha } from "@/lib/red-monitoreo-fichas-mapa";
import { interpretarPunto, sinLimite } from "@/lib/red-monitoreo-interpretacion";
import type { Descripcion } from "@/lib/red-monitoreo-secciones";
import { temasDe } from "@/lib/red-monitoreo-resumen-temas";
import { ResumenTemas } from "@/components/red-monitoreo/ResumenTemas";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { DescripcionSeccion } from "@/components/red-monitoreo/DescripcionSeccion";
import { AvanceCorrientes, PanelAvance } from "@/components/red-monitoreo/AvanceAgua";
import { CaudalPuntos, PanelCaudal } from "@/components/red-monitoreo/CaudalAgua";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { paraCruce, PanoramaDetalle } from "@/components/red-monitoreo/PanoramaDetalle";
import { PanoramaTabla } from "@/components/red-monitoreo/PanoramaTabla";
import type { Paso } from "@/components/red-monitoreo/PasosCarga";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { plural } from "@/lib/red-monitoreo-formato";
import { interpretarZona, lugarDeZona, motivo, NIVELES, puntosPorVisitar, RADIO_ZONA, tramitesDeZona, tramitesProximos, zonasPorVisitar, type Nivel } from "@/lib/red-monitoreo-zonas";
import { PanelZona, PanelZonas, ZonasVisita } from "@/components/red-monitoreo/ZonasVisita";
import { PuntoCarga, PuntosCarga } from "@/components/red-monitoreo/PuntoCarga";
import { MapaPanorama, NUMERADOS, type Entorno, type MarcaZona } from "@/components/red-monitoreo/MapaPanorama";
import { Relieve } from "@/components/red-monitoreo/Relieve";
import { TablaColores } from "@/components/red-monitoreo/TablaColores";
import { Icono } from "@/components/red-monitoreo/iconos";

export type DatoPanel = { icono: string; rotulo: string; vista: ClaveVista; valor: string; detalle: string; color?: { fondo: string; texto: string } };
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
  /** Qué muestra, para qué sirve y cómo se usa cada vista. */
  descripciones: Record<ClaveVista, Descripcion>;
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
  avance: Avance;
  /** El último aforo de cada punto y su caudal habitual. */
  caudal: AforoPunto[];
  /** Lo que pide la dirección al entrar. */
  inicio: { vista: ClaveVista; municipio: string | null; paso: Paso; rio?: string; parametro?: string; /** Año con el que se compara el avance. */ base?: string };
  /** El selector del periodo. Va dentro del marco para que siga a la mano en pantalla completa. */
  children: ReactNode;
};

const SIN_PUNTOS: PuntoPanorama[] = [];
const CAPAS_TERRITORIO = CONSERVACION.map((c) => c.id);
const SIN_CAPAS: typeof CAPAS_TERRITORIO = [];
const ubicar = ({ id, lat, lon }: { id: string; lat: number; lon: number }) => ({ id, lat, lon });

/** El mapa con sus vistas y, al lado, las cifras de la jurisdicción o del municipio que se toque. */
export function PanoramaVista({ malla, nombres, puntos, municipios, total, cifras, subtitulos, interpretaciones, descripciones, textoPeriodo, prioridades, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios, sustentos, interno, permisos, periodo, recorridos, avance, caudal, inicio, children }: Props) {
  const [vista, setVista] = useState<ClaveVista>(inicio.vista);
  const [elegido, setElegido] = useState<string | null>(inicio.municipio);
  const [paso, setPaso] = useState<Paso>(inicio.paso);
  const [tocado, setTocado] = useState<string | null>(null);
  const elegir = (m: string | null, p: PuntoPanorama | null = null) => {
    setElegido(m);
    setTocado(p?.id ?? null);
    // Con la comparación abierta, tocar un punto lleva a su cuenta.
    if (p?.carga) setPaso((x) => (x === 1 ? 5 : x));
    setZonaId(null);
  };
  const [zonaId, setZonaId] = useState<string | null>(null);
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [km, setKm] = useState<Radio>(2);
  const [capas, setCapas] = useState({ agua: true, aire: true });
  const [completa, setCompleta] = useState(false);
  /** El relieve en 3D solo se ofrece en Resumen: muestra las montañas, no más datos. */
  const [montanas, setMontanas] = useState(false);
  const en3D = montanas && vista === "relieve";
  const marco = useRef<HTMLElement>(null);
  const v = VISTAS_RELIEVE[vista];
  const colores = useMemo(() => (v.de && vista !== "carga" && vista !== "territorio" ? Object.fromEntries(municipios.map((f) => [f.municipio, v.de!(f, { rangoIncendios })?.fondo ?? null])) : null), [v, vista, municipios, rangoIncendios]);
  const enCarga = vista === "carga";
  // Al cambiar de periodo el punto conserva su selección, con las cifras nuevas.
  const enAvance = vista === "avance";
  const enCaudal = vista === "caudal";
  const punto = puntos.find((p) => p.id === tocado && vista !== "zonas" && !enAvance && !enCaudal && (!enCarga || p.carga));
  const [cruce] = enCarga && punto ? paraCruce(punto) : [];
  const cerca = useMemo(() => (enCarga && permisos && punto ? porRevisar(cercanos(punto, permisos.permisos, km)) : null), [enCarga, permisos, punto, km]);
  const entorno = useMemo(() => (cerca && punto ? { ...ubicar(punto), km, cerca } : null), [cerca, punto, km]);
  const enZonas = vista === "zonas";
  const filasAforo = useMemo(() => (enCaudal ? filasCaudal(caudal.filter((p) => (elegido ? p.municipio === elegido : p.municipio)), permisos, km) : []), [enCaudal, caudal, elegido, permisos, km]);
  const puntosAforo = useMemo(() => (enCaudal ? puntosDeCaudal(caudal) : null), [enCaudal, caudal]);
  const aforo = filasAforo.find((f) => f.punto.id === tocado);
  const concesiones = useMemo(() => (aforo && permisos ? concesionesDe(aforo.punto, permisos, km) : null), [aforo, permisos, km]);
  const entornoAforo = useMemo<Entorno | null>(() => (aforo && concesiones ? { ...ubicar(aforo.punto), km, cerca: concesiones, puntos: [{ ...ubicar(aforo.punto), rotulo: `${aforo.punto.codigo}: ${puntosDeCaudal([aforo.punto])[0].valor}`, color: NIVELES_CAUDAL[aforo.nivel].fondo }] } : null), [aforo, concesiones, km]);
  // Si el año elegido no tiene con qué compararse en el periodo nuevo, se usa el más cercano.
  const anios = useMemo(() => aniosComparables(avance), [avance]);
  const [anioElegido, setAnioElegido] = useState(inicio.base);
  const base = anios.find((a) => a === anioElegido) ?? anios.at(-1) ?? null;
  const deAvance = useMemo(() => avance.puntos.filter((p) => (elegido ? p.municipio === elegido : p.municipio)), [avance, elegido]);
  const puntosAvance = useMemo(() => (enAvance && base ? puntosDeAvance(avance.puntos, base) : null), [enAvance, avance, base]);
  const conAvance = enAvance && puntosAvance?.some((p) => p.id === tocado) ? avance.puntos.find((p) => p.id === tocado) : undefined;
  // La numeración es la de toda la jurisdicción: al filtrar por municipio, cada zona conserva su número.
  const todasZonas = useMemo(() => zonasPorVisitar(puntosPorVisitar(puntos, prioridades)), [puntos, prioridades]);
  const delLugar = useMemo(() => todasZonas.filter((z) => !elegido || z.puntos.some((p) => p.municipio === elegido)), [todasZonas, elegido]);
  const temas = useMemo(() => {
    if (vista !== "relieve") return [];
    const suyos = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (elegido ? x.municipio === elegido : x.municipio));
    return temasDe({ lugar: municipios.find((f) => f.municipio === elegido) ?? total, municipios, zonas: delLugar, puntos: suyos(puntos), avance: deAvance, base, caudal: filasCaudal(suyos(caudal), permisos, 2) });
  }, [vista, elegido, municipios, total, delLugar, puntos, deAvance, base, caudal, permisos]);
  const zonas = useMemo(() => delLugar.filter((z) => !nivel || z.nivel === nivel), [delLugar, nivel]);
  const zona = enZonas ? (delLugar.find((z) => z.id === zonaId) ?? null) : null;
  const deZona = useMemo(() => (zona && permisos ? tramitesDeZona(zona, permisos.permisos) : null), [zona, permisos]);
  const entornoZona = useMemo<Entorno | null>(() => (zona ? { ...ubicar(zona.puntos[0]), km: RADIO_ZONA, cerca: deZona ?? [], puntos: zona.puntos.map((p) => ({ ...ubicar(p), rotulo: rotuloPuntoZona(p), color: NIVELES[p.nivel].fondo, ficha: fichaPuntoZona(p) })) } : null), [zona, deZona]);
  const marcas = useMemo<MarcaZona[]>(() => (enZonas ? zonas.map((z) => ({ ...ubicar(z.puntos[0]), n: z.n, fondo: NIVELES[z.nivel].fondo, texto: NIVELES[z.nivel].texto, titulo: `Zona ${z.n}: ${lugarDeZona(z).corriente}, ${lugarDeZona(z).municipio}. ${motivo(z.puntos[0])}` })) : []), [enZonas, zonas]);
  const proximos = useMemo(() => (zona && permisos && !deZona?.length ? tramitesProximos(zona, permisos.permisos) : []), [zona, permisos, deZona]);
  const fichaMunicipio = (m: string): Ficha => {
    const zonasDe = todasZonas.filter((z) => z.puntos.some((p) => p.municipio === m));
    const comparados = (puntosAvance ?? puntosAforo ?? []).filter((p) => p.municipio === m);
    const cuenta = v.leyenda.flatMap(({ nombre }): Ficha["filas"] => { const n = comparados.filter((p) => p.categoria.nombre === nombre).length; return n ? [[nombre, plural(n, "punto", "puntos")]] : []; });
    const filas: Ficha["filas"] = enZonas
      ? [
          ["Zonas por visitar", zonasDe.length ? zonasDe.map((z) => `Zona ${z.n}, ${lugarDeZona(z).corriente}, prioridad ${NIVELES[z.nivel].nombre.toLowerCase()}`).join("; ") : "Ninguna"],
          ...(permisos && zonasDe.length ? [["Trámites ambientales con resolución de fondo en esas zonas", String(new Set(zonasDe.flatMap((z) => tramitesDeZona(z, permisos.permisos).map((t) => t.clave))).size)] as [string, string]] : []),
        ]
      : enAvance || enCaudal
        ? cuenta.length ? cuenta : [["Puntos", "Ninguno con datos en estas fechas"]]
        : (cifras[m] ?? []).filter((d) => vista === "relieve" || d.vista === vista).map((d) => [d.rotulo, vista === "relieve" ? d.valor : `${d.valor}. ${d.detalle}`]);
    return { titulo: m, clase: subtitulos[m] ?? "", filas, enlace: { ruta: enlace("municipio", { nombre: m }), texto: "Abrir su ficha ambiental" } };
  };
  const abrirZona = (id: string) => {
    setZonaId(id);
    marco.current?.scrollIntoView({ behavior: "smooth" });
  };
  const hayCarga = puntos.some((p) => p.carga);
  // Cada vista muestra solo lo suyo: los índices de aire y agua no van sobre la lluvia o los incendios.
  const visibles = { agua: vista === "agua" || enAvance || (enCaudal && !entornoAforo) || (vista === "relieve" && capas.agua), aire: vista === "relieve" && capas.aire };
  const escalas: ClaveEscala[] = [
    ...(enCarga && hayCarga ? (["columna"] as const) : []),
    ...(cerca ? (["tramites"] as const) : []),
    ...(enZonas && deZona?.length ? (["tramites"] as const) : []),
    ...(concesiones?.length ? (["concesiones"] as const) : []),
    ...(enCarga ? [] : vista === "relieve" ? (en3D ? (["altura"] as const) : []) : [vista === "territorio" ? ("conservacion" as const) : vista]),
    ...(visibles.aire ? (["aire"] as const) : []),
    ...(visibles.agua && !enAvance && !enCaudal ? (["ica7"] as const) : []),
  ];
  const verPaso3 = () => {
    setPaso(3);
    requestAnimationFrame(() => document.getElementById("pasos")?.scrollIntoView({ behavior: "smooth" }));
  };
  const enlace = (ruta: string, q: Record<string, string | null>) => `/red-monitoreo/${ruta}?${new URLSearchParams(Object.entries({ ...q, ...periodo }).flatMap(([k, x]) => (x ? [[k, x]] : [])))}`;
  const sinDato = colores !== null && Object.values(colores).includes(null);

  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marco.current);
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : marco.current?.requestFullscreen());

  return (
    <>
    <section ref={marco} className={`grid border border-stone-200 bg-white lg:grid-cols-[minmax(0,1fr)_21rem] ${completa ? "h-screen grid-rows-[auto_auto_minmax(0,1fr)_auto]" : "rounded-md"} print:hidden`}>
      <div data-guia="periodo" className="relative z-20 border-b border-stone-200 px-4 py-2 lg:col-span-2">{children}</div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-1.5 lg:col-span-2">
        <div role="group" aria-label="Vista del mapa" className="flex flex-wrap gap-1">
          {(Object.keys(VISTAS_RELIEVE) as ClaveVista[]).map((k) => (
            <button key={k} type="button" aria-pressed={k === vista} onClick={() => setVista(k)} className={`rounded px-2 py-1.5 text-xs font-medium ${k === vista ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
              {VISTAS_RELIEVE[k].nombre}
            </button>
          ))}
        </div>
        <button type="button" onClick={alternar} title={completa ? "Salir de pantalla completa" : "Ver en pantalla completa"} className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
          {completa ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
          {completa ? "Salir" : "Ampliar"}
        </button>
      </div>
      {!completa && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-stone-200 px-4 py-2 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Icono de={v.nombre} className="h-5 w-5 text-cdmb-600" />{v.nombre}</h2>
          <DescripcionSeccion descripcion={descripciones[vista]} />
        </div>
      )}
      <div data-guia="mapa" className="relative min-w-0 bg-[#f3f7f4]">
        {vista === "relieve" && (
          <div role="group" aria-label="Tipo de mapa" className="absolute right-3 top-3 z-10 flex gap-1 rounded-md border border-stone-300 bg-white p-1 print:hidden">
            {([[false, "Mapa", Plano], [true, "Relieve 3D", Mountain]] as const).map(([k, rotulo, Signo]) => (
              <button key={rotulo} type="button" aria-pressed={k === montanas} onClick={() => setMontanas(k)} className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${k === montanas ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
                <Signo className="h-3.5 w-3.5" aria-hidden />
                {rotulo}
              </button>
            ))}
          </div>
        )}
        {en3D ? (
          <Relieve malla={malla} nombres={nombres} puntos={puntos} elegido={elegido} alElegir={elegir} capas={visibles} girar={completa && !elegido} className={completa ? "h-full" : "h-full min-h-[42rem]"} />
        ) : (
          <MapaPanorama puntos={enAvance ? (puntosAvance ?? SIN_PUNTOS) : (puntosAforo ?? puntos)} colores={colores} elegido={elegido} alElegir={elegir} capas={visibles} carga={enCarga} entorno={entorno ?? entornoAforo ?? entornoZona} zonas={marcas} alTocarZona={setZonaId} contexto={vista === "territorio" ? CAPAS_TERRITORIO : SIN_CAPAS} fichaPunto={(p) => fichaPunto(p, vista === "relieve" || vista === "agua" ? prioridades.find((x) => x.id === p.id) : undefined)} fichaMunicipio={fichaMunicipio} className={completa ? "h-full" : "h-full min-h-[42rem]"} />
        )}
        <div data-guia="leyenda" className={`absolute bottom-3 left-3 z-10 max-w-[18rem] rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 ${cerca || zona ? "hidden sm:block" : ""}`}>
          {!enCarga && <p className="font-semibold text-stone-900">{zona ? `Zona ${zona.n}, ${lugarDeZona(zona).corriente}` : vista === "territorio" ? "Páramo y áreas protegidas" : v.mide}</p>}
          {zona && <p className="mt-1">Cada cuadro es un punto donde la CDMB toma muestras de agua. El color es su prioridad:</p>}
          {!enCarga && v.leyenda.length > 0 && (
            <ul className={`mt-1.5 ${zona ? "flex flex-wrap gap-x-3" : "space-y-1"}`}>
              {[...(vista === "territorio" ? CONSERVACION.map((c) => ({ fondo: c.color, nombre: c.etiqueta })) : v.leyenda), ...(concesiones?.length ? [{ fondo: CLASES.concesion.color, nombre: `Concesión de aguas a ${km} km o menos` }] : []), ...(sinDato ? [{ fondo: SIN_DATO, nombre: "Sin dato" }] : [])].map((p) => (
                <li key={p.nombre} className="flex items-center gap-1.5">
                  <span className="h-3 w-3 flex-none rounded-sm" style={{ backgroundColor: p.fondo }} aria-hidden />
                  {p.nombre}
                </li>
              ))}
            </ul>
          )}
          {zona && deZona && (
            <div className="mt-1.5 space-y-1 border-t border-stone-200 pt-1.5">
              <p className="font-semibold text-stone-900">{deZona.length ? `${plural(deZona.length, "trámite ambiental", "trámites ambientales")} con resolución de fondo` : `No hay trámites ambientales con resolución de fondo ubicados a ${RADIO_ZONA} km o menos`}</p>
              {contar(deZona).map(({ clase, n }) => <p key={clase} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[clase].color }} aria-hidden />{plural(n, CLASES[clase].uno, CLASES[clase].varios)}</p>)}
              {deZona.length > 0 && <p>Toque un círculo para ver el trámite.{deZona.length > NUMERADOS && ` Los ${NUMERADOS} con número se revisan primero.`}</p>}
            </div>
          )}
          {!enCarga && !zona && <p className="mt-1.5 border-t border-stone-200 pt-1.5">{enZonas ? "Toque un número para ver qué incumple el agua y qué trámites hay cerca." : en3D ? "Toque un municipio para ver sus cifras." : "Toque un municipio o un punto para ver sus datos."}</p>}
          {enCarga && (
            <div className="space-y-1">
              <p className="font-semibold text-stone-900">{hayCarga ? "Círculo: entre más grande, más kg/día de DBO5" : "Ninguna muestra de estas fechas trae caudal"}</p>
              {hayCarga && [[COLUMNA.pasa, "Supera su carga máxima"], [COLUMNA.cabe, "No la supera"], [COLUMNA.sin, "Sin objetivo de calidad para comparar"]].map(([color, texto]) => (
                <p key={texto} className="flex items-center gap-1.5"><span className="h-3 w-3 flex-none rounded-full" style={{ backgroundColor: color }} aria-hidden />{texto}</p>
              ))}
              {hayCarga && !punto && <p className="border-t border-stone-200 pt-1.5">Toque un círculo para ver su cálculo{permisos && " y los trámites con resolución que tiene cerca"}.</p>}
              {cerca && (
                <>
                  <p className="border-t border-stone-200 pt-1.5 font-semibold text-stone-900">Trámites con resolución a {km} km o menos</p>
                  {ORDEN.map((c) => <p key={c} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[c].color }} aria-hidden />{CLASES[c].nombre}</p>)}
                  <p className="flex items-center gap-1.5 border-t border-stone-200 pt-1.5"><span className="h-0.5 w-3.5 flex-none bg-[#1c4a36]" aria-hidden />Límite de {km} km, en línea recta</p>
                  {cerca.length > 0 && <p>Los números son el orden de revisión, el mismo de la lista. Toque un trámite para ver sus datos.</p>}
                </>
              )}
            </div>
          )}
          {vista === "relieve" && <div className="mt-2 space-y-1 border-t border-stone-200 pt-2">
            {([["aire", "Estaciones de calidad del aire, color del ICA"], ["agua", "Puntos de agua, color del ICA7"]] as const).map(([k, rotulo]) => (
              <label key={k} className="flex cursor-pointer items-start gap-1.5">
                <input type="checkbox" checked={capas[k]} onChange={(e) => setCapas({ ...capas, [k]: e.target.checked })} className="mt-0.5 accent-cdmb-600" />
                {rotulo}
              </label>
            ))}
          </div>}
        </div>
      </div>

      <aside data-guia="panel" className="flex min-h-0 flex-col overflow-y-auto border-t border-stone-200 lg:border-l lg:border-t-0" aria-live="polite">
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
        {enCarga && !punto && <PuntosCarga conTramites={permisos !== null} puntos={puntos.filter((p) => !elegido || p.municipio === elegido)} alElegir={(p) => elegir(p.municipio, p)} />}
        {enCaudal ? (filasAforo.length ? <PanelCaudal filas={filasAforo} fila={aforo} cerca={concesiones} km={km} alCambiar={setKm} alElegir={(p) => setTocado(p?.id ?? null)} volver={elegido ?? "la jurisdicción"} /> : <p className="flex-1 px-4 py-3 text-sm text-stone-700">Ninguna muestra de estas fechas trae caudal.</p>) : enAvance ? (base ? <PanelAvance puntos={deAvance} punto={conAvance} anios={anios} base={base} actual={avance.actual} alCambiar={setAnioElegido} alElegir={(p) => setTocado(p?.id ?? null)} /> : <p className="flex-1 px-4 py-3 text-sm text-stone-700">No hay un año anterior con los mismos puntos y parámetros. Elija arriba un periodo más reciente.</p>) : enZonas ? (zona ? <PanelZona zona={zona} tramites={deZona} proximos={proximos} alVolver={() => setZonaId(null)} /> : <PanelZonas zonas={zonas} todas={delLugar} evaluados={prioridades.filter((p) => (elegido ? p.municipio === elegido : p.municipio)).length} nivel={nivel} alFiltrar={setNivel} alElegir={abrirZona} />) : cruce ? <PuntoCarga punto={cruce} nota={cruce.admite === null ? sinLimite(punto!.carga!) : null} cerca={cerca} km={km} alCambiar={setKm} alVolver={() => elegir(elegido)} alVerTodos={verPaso3} volver={elegido ?? "la jurisdicción"} /> :
        <dl className="flex-1 divide-y divide-stone-100">
          {(cifras[elegido ?? ""] ?? []).filter((d) => vista === "relieve" || (d.vista === vista && !(enCarga && hayCarga))).map((d) => (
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
      {!completa && <TablaColores titulo={`Tabla de colores: ${v.nombre.toLowerCase()}`} escalas={escalas} sinDato={!enZonas && !enCarga && !enAvance && !enCaudal} className="border-t border-stone-200 px-4 py-3 lg:col-span-2" />}
      <div data-guia="interpretacion" className="lg:col-span-2">
      <Interpretacion
        className="border-t border-stone-200"
        sobre={`${aforo ? `caudal de ${aforo.punto.codigo}` : enAvance ? `avance de ${conAvance?.codigo ?? elegido ?? "la jurisdicción"}${base ? `, ${base} frente a ${avance.actual}` : ""}` : zona ? `zona ${zona.n}, ${lugarDeZona(zona).municipio}` : punto ? (punto.nombre.includes(punto.codigo) ? punto.nombre : `${punto.codigo}, ${punto.nombre}`) : `${v.nombre.toLowerCase()} de ${elegido ?? "la jurisdicción"}`}${enAvance ? "" : `, ${textoPeriodo}`}`}
        // En carga, cuántos puntos pasan y dónde más sobra lo dice el resumen de abajo.
        frases={enCaudal ? (aforo ? interpretarPuntoCaudal(aforo, km) : interpretarCaudal(elegido ?? "la jurisdicción", filasAforo, km)) : enAvance ? (base ? (conAvance ? interpretarPuntoAvance(conAvance, base, avance.actual) : interpretarAvance(elegido ?? "la jurisdicción", deAvance, base, avance.actual)) : ["No hay un año anterior con el que se pueda comparar este periodo."]) : zona ? interpretarZona(zona, deZona) : punto ? [...interpretarPunto(punto, enCarga, periodo !== null), ...(cerca && cruce ? interpretarCruce(cruce, cerca, km, false) : [])] : (interpretaciones[elegido ?? ""]?.[vista] ?? []).filter((_, i, xs) => !enCarga || xs.length < 3 || i !== 1)}
      />
      </div>
    </section>
    {enAvance && base && <AvanceCorrientes key={`${elegido}|${conAvance?.codigo}`} lugar={elegido ?? "la jurisdicción"} puntos={deAvance} base={base} actual={avance.actual} elegido={conAvance?.codigo} alElegir={(p) => { setTocado(p.id); marco.current?.scrollIntoView({ behavior: "smooth" }); }} />}
    {enCaudal && <CaudalPuntos lugar={elegido ?? "la jurisdicción"} filas={filasAforo} km={km} elegido={aforo?.punto.id} alElegir={(p) => { setTocado(p.id); marco.current?.scrollIntoView({ behavior: "smooth" }); }} />}
    {enZonas && <ZonasVisita lugar={elegido ?? "la jurisdicción"} zonas={zonas} elegida={zona} tramites={deZona} contarTramites={permisos && ((z) => tramitesDeZona(z, permisos.permisos))} alElegir={abrirZona} />}
    <PanoramaDetalle {...{ vista, elegido, municipios, puntos, prioridades, rangoAgua, rangoLluvia, rangoIncendios, periodo, interno, permisos }} punto={enCarga ? punto : undefined} radio={{ km, cambiar: setKm }} pasos={{ paso, cambiar: setPaso }} recorridos={recorridos} inicio={inicio} frasesCarga={interpretaciones[elegido ?? ""]?.carga ?? []} />
    {vista === "relieve" && (
      <UnoALaVez
        rotulo="Resumen de la jurisdicción"
        resultados={[
          { nombre: "Situación por tema", icono: "Interpretación", contenido: <ResumenTemas lugar={elegido ?? "la jurisdicción"} periodo={textoPeriodo} temas={temas} alAbrir={(k) => { setVista(k); marco.current?.scrollIntoView({ behavior: "smooth" }); }} /> },
          { nombre: "Estado por municipio", icono: "Municipio", contenido: <PanoramaTabla p={{ total, municipios, periodo, textoPeriodo, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios }} vista={vista} elegido={elegido} alElegir={elegir} /> },
        ]}
      />
    )}
    {sustentos[vista] && (
      <Plegado opcional titulo={vista === "relieve" ? "Sustento técnico: fórmula del índice de calidad del aire" : `Sustento técnico de ${v.nombre.toLowerCase()}: fórmulas, tablas y campos`}>
        {sustentos[vista]}
      </Plegado>
    )}
    </>
  );
}
