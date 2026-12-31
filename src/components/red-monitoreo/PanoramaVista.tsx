"use client";

import { SEGUIMIENTO_PASADO, type Partes } from "@/lib/red-monitoreo-partes";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, LoaderCircle, Map as Plano, Maximize2, Minimize2, Mountain, X } from "lucide-react";
import type { FilaMunicipio, Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import type { Recorridos } from "@/lib/red-monitoreo-recorridos";
import type { Rango } from "@/lib/red-monitoreo";
import { CONSERVACION, VISTAS_RELIEVE, type ClaveEscala, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { cercanos, interpretarCruce, porRevisar, type Permisos, type Radio } from "@/lib/red-monitoreo-cruce";
import { aniosComparables, interpretarAvance, interpretarPuntoAvance, puntosDeAvance, type Avance } from "@/lib/red-monitoreo-avance";
import { concesionesDe, filasCaudal, interpretarCaudal, interpretarPuntoCaudal, NIVELES_CAUDAL, puntosDeCaudal, type PuntoCaudal as AforoPunto } from "@/lib/red-monitoreo-caudal";
import { fichaPunto, fichaPuntoZona, rotuloPuntoZona, type Ficha } from "@/lib/red-monitoreo-fichas-mapa";
import { interpretarPunto, sinLimite } from "@/lib/red-monitoreo-interpretacion";
import type { Descripcion } from "@/lib/red-monitoreo-secciones";
import { temasDe } from "@/lib/red-monitoreo-resumen-temas";
import { ResumenTemas } from "@/components/red-monitoreo/ResumenTemas";
import { resultadosDetalle } from "@/components/red-monitoreo/DetalleMunicipio";
import type { Bloque } from "@/lib/red-monitoreo-detalle";
import { UnoALaVez, type Resultado } from "@/components/red-monitoreo/UnoALaVez";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { Emblema } from "@/components/red-monitoreo/Emblema";
import { CargaLugar } from "@/components/red-monitoreo/CargaLugar";
import { CumplimientoPuntos, InterpretacionLugar, UltimaMedicion } from "@/components/red-monitoreo/FichaPartes";
import { PeriodoPanorama } from "@/components/red-monitoreo/PeriodoPanorama";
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
import { FranjaColores } from "@/components/red-monitoreo/TablaColores";
import { Icono } from "@/components/red-monitoreo/iconos";

export type DatoPanel = { icono: string; rotulo: string; vista: ClaveVista; valor: string; detalle: string; /** El detalle sin las cifras que Resumen ya trae en su tabla. */ breve?: string; color?: { fondo: string; texto: string } };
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
  interpretaciones: Record<string, Record<ClaveVista, Partes | null>>;
  /** Qué muestra, para qué sirve y cómo se usa cada vista. */
  descripciones: Record<ClaveVista, Descripcion>;
  /** De qué fechas son los datos de cada vista. */
  fechas: Record<ClaveVista, string>;
  prioridades: Prioridad[];
  /** Con el último año de muestras, sin importar el periodo: de aquí salen las zonas por visitar. */
  alDia: { puntos: PuntoPanorama[]; prioridades: Prioridad[] };
  /** El periodo elegido termina antes de los últimos datos: no se sugieren visitas con él. */
  pasado: boolean;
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
  /** Fechas elegidas. */
  periodo: Rango | null;
  recorridos: Recorridos;
  avance: Avance;
  /** El último aforo de cada punto y su caudal habitual. */
  caudal: AforoPunto[];
  /** Lo que pide la dirección al entrar. */
  inicio: { vista: ClaveVista; municipio: string | null; paso: Paso; rio?: string; parametro?: string; /** Año con el que se compara el avance. */ base?: string };
  /** El desglose por parámetro, muestra, mes o vereda de cada municipio. */
  detalles: Record<string, Bloque[]>;
  /** Los sismos más recientes, por lugar. Null si no hay registros cargados. */
  sismos: Record<string, ReactNode> | null;
  /** Lo que se puede elegir en el selector del periodo. */
  periodos: { limites: Rango; meses: string[]; anios: string[] } | null;
  /** La ficha del lugar que pide la dirección, para el PDF. */
  impresa: ReactNode;
};

const SIN_PUNTOS: PuntoPanorama[] = [];
const CAPAS_TERRITORIO = CONSERVACION.map((c) => c.id);
const SIN_CAPAS: typeof CAPAS_TERRITORIO = [];
const RUTA = "/red-monitoreo/municipio";
const ubicar = ({ id, lat, lon }: { id: string; lat: number; lon: number }) => ({ id, lat, lon });

/** La Ficha ambiental: el mapa con sus temas, al lado las cifras de la jurisdicción o del municipio que se elija y, debajo, los resultados del tema. */
/** En toda la jurisdicción hay más de cien puntos evaluados: Resumen trae los de menor cumplimiento. */
/** Con un periodo pasado no se recomienda una actuación con esas cifras. */
const conSeguimiento = (l: Partes | null, pasado: boolean): Partes | null => (l && pasado ? { ...l, seguimiento: SEGUIMIENTO_PASADO } : l);
const MAX_PUNTOS = 20;

/** La lista de la ficha se reúne por materia, para encontrar cada análisis. */
const MATERIAS: [string, string[]][] = [
  ["General", ["Situación por tema", "Estado por municipio", "Interpretación de los datos", "Comparación entre municipios", "Última medición de cada punto"]],
  ["Calidad del agua", ["Cumplimiento por punto", "Cumplimiento por parámetro", "Tipo de contaminación", "Avance por parámetro", "Parámetros por verificar en cada punto"]],
  ["Carga y caudal", ["Carga de materia orgánica (DBO5)", "Cálculo de la carga de DBO5", "Carga de sólidos, nitrógeno y fósforo", "Caudal y calidad del agua"]],
  ["Territorio y clima", ["Diferencia acumulada de lluvia", "Puntos de calor por vereda", "Conservación del territorio", "Sismos"]],
];
const porMateria = (resultados: Resultado[]): Resultado[] => {
  const nombrados = new Set(MATERIAS.flatMap(([, nombres]) => nombres));
  return [...MATERIAS.flatMap(([grupo, nombres]) => nombres.flatMap((n) => resultados.filter((r) => r.nombre === n).map((r) => ({ ...r, grupo })))), ...resultados.filter((r) => !nombrados.has(r.nombre))];
};

export function PanoramaVista({ malla, nombres, puntos, municipios, total, cifras, subtitulos, interpretaciones, descripciones, fechas, prioridades, alDia, pasado, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios, sustentos, interno, permisos, periodo, recorridos, avance, detalles, caudal, inicio, sismos, periodos, impresa }: Props) {
  const [vista, setVista] = useState<ClaveVista>(inicio.vista);
  const [elegido, setElegido] = useState<string | null>(inicio.municipio);
  const [paso, setPaso] = useState<Paso>(inicio.paso);
  const [tocado, setTocado] = useState<string | null>(null);
  const router = useRouter();
  const [trayendo, traer] = useTransition();
  const filtros = (m: string | null, k: ClaveVista) => ({ vista: k === "relieve" ? null : k, municipio: m });
  const direccion = (m: string | null, k: ClaveVista) => {
    const q = new URLSearchParams(Object.entries({ ...filtros(m, k), ...periodo }).flatMap(([c, x]) => (x ? [[c, x]] : [])));
    return q.size ? `${RUTA}?${q}` : RUTA;
  };
  const verTema = (k: ClaveVista) => {
    setVista(k);
    window.history.replaceState(null, "", direccion(elegido, k));
  };
  const elegir = (m: string | null, p: PuntoPanorama | null = null) => {
    setElegido(m);
    // La pantalla cambia de una vez; la dirección trae del servidor la ficha del lugar para el PDF.
    if (m !== elegido) traer(() => router.replace(direccion(m, vista), { scroll: false }));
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
  const lugar = elegido ?? "la jurisdicción";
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
  const todasZonas = useMemo(() => zonasPorVisitar(puntosPorVisitar(alDia.puntos, alDia.prioridades)), [alDia]);
  const delLugar = useMemo(() => todasZonas.filter((z) => !elegido || z.puntos.some((p) => p.municipio === elegido)), [todasZonas, elegido]);
  const temas = useMemo(() => {
    if (vista !== "relieve") return [];
    const suyos = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (elegido ? x.municipio === elegido : x.municipio));
    return temasDe({ lugar: municipios.find((f) => f.municipio === elegido) ?? total, municipios, zonas: pasado ? [] : delLugar, puntos: suyos(puntos), avance: deAvance, base, caudal: filasCaudal(suyos(caudal), permisos, 2), conPeriodo: periodo !== null });
  }, [vista, elegido, municipios, total, delLugar, pasado, puntos, deAvance, base, caudal, permisos, periodo]);
  const zonas = useMemo(() => delLugar.filter((z) => !nivel || z.nivel === nivel), [delLugar, nivel]);
  const zona = enZonas ? (delLugar.find((z) => z.id === zonaId) ?? null) : null;
  // La estación, el aforo o la carga de un punto ya dicen su día en la interpretación.
  const deFechas = enAvance || enZonas ? "" : periodo ? fechas[vista] : aforo || (punto && (punto.red === "AIRE" || enCarga)) ? "" : punto ? fechas.agua : fechas[vista];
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
    return { titulo: m, clase: subtitulos[m] ?? "", filas };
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
  const sinDato = colores !== null && Object.values(colores).includes(null);

  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marco.current);
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : marco.current?.requestFullscreen());

  // Resumen reúne los análisis de todos los temas; cada tema trae los suyos.
  const extras = resultadosDetalle((detalles[elegido ?? ""] ?? []).filter((b) => vista === "relieve" || b.vista === vista));
  const general = (
    <div className="space-y-5 print:space-y-5">
      {enAvance && base && <AvanceCorrientes key={`${elegido}|${conAvance?.codigo}`} lugar={lugar} puntos={deAvance} base={base} actual={avance.actual} elegido={conAvance?.codigo} alElegir={(p) => { setTocado(p.id); marco.current?.scrollIntoView({ behavior: "smooth" }); }} />}
      {enCaudal && <CaudalPuntos lugar={lugar} filas={filasAforo} km={km} elegido={aforo?.punto.id} alElegir={(p) => { setTocado(p.id); marco.current?.scrollIntoView({ behavior: "smooth" }); }} />}
      {enZonas && <ZonasVisita lugar={lugar} zonas={zonas} elegida={zona} tramites={deZona} contarTramites={permisos && ((z) => tramitesDeZona(z, permisos.permisos))} alElegir={abrirZona} />}
      <PanoramaDetalle {...{ vista, elegido, municipios, puntos, prioridades, rangoAgua, rangoLluvia, rangoIncendios, periodo, interno, permisos }} punto={enCarga ? punto : undefined} radio={{ km, cambiar: setKm }} pasos={{ paso, cambiar: setPaso }} recorridos={recorridos} inicio={inicio} pasado={pasado} extras={enCarga ? extras : []} lecturaCarga={interpretaciones[elegido ?? ""]?.carga ?? null} />
    </div>
  );
    const evaluados = prioridades.filter((p) => (elegido ? p.municipio === elegido : p.municipio));
  const cargaLugar = { lugar, puntos: puntos.filter((p) => (elegido ? p.municipio === elegido : p.municipio)), lectura: interpretaciones[elegido ?? ""]?.carga ?? null, interno, conMunicipio: !elegido };
  const deSismos = sismos?.[elegido ?? ""];
  return (
    <>
    <header data-guia="titulo" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-1 basis-80 items-center gap-3">
        <Emblema de="Ficha ambiental" className="h-14 w-14" />
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight text-stone-900">Ficha ambiental de {lugar}</h1>
          <p className="text-sm text-stone-600">{subtitulos[elegido ?? ""]}</p>
        </div>
      </div>
      {/* El PDF lleva la ficha del lugar elegido: espera a que llegue. */}
      <fieldset data-guia="descargas" disabled={trayendo} className="flex items-center gap-2 disabled:opacity-50 print:hidden">
        {trayendo && <LoaderCircle className="h-5 w-5 animate-spin text-cdmb-600" aria-label="Preparando la ficha" />}
        <BotonImprimir texto="Ficha (PDF)" />
      </fieldset>
    </header>
    {impresa}
    <div className="space-y-4 print:hidden">
    <section ref={marco} className={`grid border border-stone-200 bg-white lg:grid-cols-[minmax(0,1fr)_21rem] ${completa ? "h-screen grid-rows-[auto_auto_auto_minmax(0,1fr)]" : "rounded-md"}`}>
      <div data-guia="municipio" className="relative z-20 flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-stone-200 px-4 py-2 lg:col-span-2">
        <label className="text-xs font-medium text-stone-600">
          Municipio
          <select value={elegido ?? ""} onChange={(e) => elegir(e.target.value || null)} className="mt-1 block h-9 w-52 rounded-md border border-cdmb-400 bg-white px-2 text-sm font-semibold text-stone-900">
            <option value="">Toda la jurisdicción</option>
            {nombres.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {enZonas ? (
          <p className="min-w-0 flex-1 basis-72 py-1.5 text-sm text-stone-800"><strong className="font-semibold text-stone-900">Muestras de agua usadas:</strong> {fechas.zonas}, las más recientes</p>
        ) : vista === "territorio" ? (
          <p className="min-w-0 flex-1 basis-72 py-1.5 text-sm text-stone-800"><strong className="font-semibold text-stone-900">Páramo y áreas protegidas:</strong> son límites del territorio y no cambian con las fechas</p>
        ) : (
          periodos && <div data-guia="periodo" className="min-w-0"><PeriodoPanorama ruta={RUTA} filtros={filtros(elegido, vista)} periodo={periodo} {...periodos} reproducir /></div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-b border-stone-200 px-4 py-1.5 lg:col-span-2 lg:flex-nowrap">
        <div role="group" aria-label="Temas de la ficha" className="grid w-full grid-cols-3 gap-1 sm:grid-cols-5 lg:w-auto lg:flex-1 lg:grid-cols-9">
          {(Object.keys(VISTAS_RELIEVE) as ClaveVista[]).map((k) => (
            <button key={k} type="button" aria-pressed={k === vista} onClick={() => verTema(k)} className={`flex flex-col items-center gap-1 rounded px-1 py-1 text-center text-xs font-medium leading-tight ${k === vista ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
              <Emblema de={VISTAS_RELIEVE[k].nombre} className="h-8 w-8" />
              {VISTAS_RELIEVE[k].nombre}
            </button>
          ))}
        </div>
        <button type="button" onClick={alternar} title={completa ? "Salir de pantalla completa" : "Ver en pantalla completa"} className="inline-flex flex-none items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
          {completa ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
          {completa ? "Salir" : "Ampliar"}
        </button>
      </div>
      {!completa && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-stone-200 px-4 py-2 lg:col-span-2">
          <h2 className="sr-only">{v.nombre}</h2>
          <DescripcionSeccion descripcion={descripciones[vista]} />
        </div>
      )}
      <FranjaColores escalas={escalas} sinDato={sinDato} />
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
        <div className={`absolute bottom-3 left-3 z-10 max-w-[18rem] space-y-1 rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 ${cerca || zona ? "hidden sm:block" : ""}`}>
          {zona ? (
            <>
              <p className="font-semibold text-stone-900">Zona {zona.n}, {lugarDeZona(zona).corriente}</p>
              <p>Cada cuadro es un punto donde la CDMB toma muestras de agua.{deZona !== null && deZona.length > 0 && ` Cada círculo es un trámite${deZona.length > NUMERADOS ? `; los ${NUMERADOS} con número se revisan primero` : ""}.`}</p>
            </>
          ) : cerca ? (
            <>
              <p className="flex items-center gap-1.5"><span className="h-0.5 w-3.5 flex-none bg-[#1c4a36]" aria-hidden />Límite de {km} km, en línea recta</p>
              {cerca.length > 0 && <p>Los números son el orden de revisión, el mismo de la lista. Toque un trámite para ver sus datos.</p>}
            </>
          ) : (
            <p>{enCarga ? (hayCarga ? `Toque un círculo para ver su cálculo${permisos ? " y los trámites con resolución que tiene cerca" : ""}. El tamaño es proporcional a los kg/día de DBO5.` : "Sin muestras con caudal en el periodo.") : enZonas ? "Toque un número para ver los parámetros que incumplen y los trámites cercanos." : en3D ? "Toque un municipio para ver sus cifras." : "Toque un municipio o un punto para ver sus datos."}</p>
          )}
          {vista === "relieve" && ([["aire", "Estaciones de calidad del aire"], ["agua", "Puntos de agua"]] as const).map(([k, rotulo]) => (
            <label key={k} className="flex cursor-pointer items-start gap-1.5">
              <input type="checkbox" checked={capas[k]} onChange={(e) => setCapas({ ...capas, [k]: e.target.checked })} className="mt-0.5 accent-cdmb-600" />
              {rotulo}
            </label>
          ))}
        </div>
      </div>

      <aside data-guia="panel" className="flex min-h-0 flex-col overflow-y-auto border-t border-stone-200 lg:border-l lg:border-t-0" aria-live="polite">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-2.5">
          <div>
            <h2 className="text-lg font-semibold leading-tight text-stone-900">{elegido ?? "Toda la jurisdicción"}</h2>
          </div>
          {elegido && (
            <button type="button" onClick={() => elegir(null)} aria-label="Volver a toda la jurisdicción" title="Volver a toda la jurisdicción" className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        {enCarga && !punto && <PuntosCarga conTramites={permisos !== null} puntos={puntos.filter((p) => !elegido || p.municipio === elegido)} alElegir={(p) => elegir(p.municipio, p)} />}
        {enCaudal ? (filasAforo.length ? <PanelCaudal filas={filasAforo} fila={aforo} cerca={concesiones} km={km} alCambiar={setKm} alElegir={(p) => setTocado(p?.id ?? null)} volver={lugar} /> : <p className="flex-1 px-4 py-3 text-sm text-stone-700">Sin muestras con caudal en el periodo.</p>) : enAvance ? (base ? <PanelAvance puntos={deAvance} punto={conAvance} anios={anios} base={base} actual={avance.actual} alCambiar={setAnioElegido} alElegir={(p) => setTocado(p?.id ?? null)} /> : <p className="flex-1 px-4 py-3 text-sm text-stone-700">No hay un año anterior con los mismos puntos y parámetros. Elija arriba un periodo más reciente.</p>) : enZonas ? (zona ? <PanelZona zona={zona} tramites={deZona} proximos={proximos} alVolver={() => setZonaId(null)} /> : <PanelZonas vacias={!zonas.length} todas={delLugar} evaluados={alDia.prioridades.filter((p) => (elegido ? p.municipio === elegido : p.municipio)).length} nivel={nivel} alFiltrar={setNivel} />) : cruce ? <PuntoCarga punto={cruce} nota={cruce.admite === null ? sinLimite(punto!.carga!) : null} cerca={cerca} km={km} alCambiar={setKm} alVolver={() => elegir(elegido)} alVerTodos={verPaso3} volver={lugar} /> :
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
                <dd className="text-xs leading-snug text-stone-600">{vista === "relieve" ? (d.breve ?? d.detalle) : d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>}
        <Interpretacion
          className="border-t border-stone-200"
          sobre={`${aforo ? `caudal de ${aforo.punto.codigo}` : enAvance ? `avance de ${conAvance?.codigo ?? lugar}${base ? `, ${base} frente a ${avance.actual}` : ""}` : zona ? `zona ${zona.n}, ${lugarDeZona(zona).municipio}` : punto ? (punto.nombre.includes(punto.codigo) ? punto.nombre : `${punto.codigo}, ${punto.nombre}`) : `${v.nombre.toLowerCase()} de ${lugar}`}${deFechas && `, ${deFechas}`}`}
          lectura={conSeguimiento(((): Partes | null => {
          if (enCaudal) return aforo ? interpretarPuntoCaudal(aforo, km) : interpretarCaudal(lugar, filasAforo, km);
          if (enAvance) {
            if (!base) return { resultado: "No hay un año anterior con muestras para este periodo.", significado: "Por lo anterior, no es posible establecer si la calidad del agua cambió.", seguimiento: "En consecuencia, se recomienda mantener el muestreo anual en los mismos puntos." };
            return conAvance ? interpretarPuntoAvance(conAvance, base, avance.actual) : interpretarAvance(lugar, deAvance, base, avance.actual);
          }
          if (zona) return interpretarZona(zona, deZona);
          if (!punto) return interpretaciones[elegido ?? ""]?.[vista] ?? null;
          const del = interpretarPunto(punto, enCarga, periodo !== null);
          if (!cerca || !cruce || pasado) return del;
          const tramites = interpretarCruce(cruce, cerca, km, false);
          const sobra = cruce.admite !== null && cruce.kg > cruce.admite;
          return { ...del, resultado: `${del.resultado} ${tramites.resultado}`, seguimiento: sobra ? tramites.seguimiento : del.seguimiento };
          })(), pasado)}
        />
        <div className="flex gap-2 border-t border-stone-200 p-2.5">
          <a href="#analisis" className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-stone-300 px-2 py-2 text-sm font-medium text-cdmb-700 hover:bg-cdmb-50">
            Análisis
            <ArrowDown className="h-4 w-4" aria-hidden />
          </a>
        </div>
      </aside>
    </section>
    <div id="analisis" className="-mt-3 scroll-mt-4" />
    {extras.length > 0 && vista !== "relieve" && !enCarga ? (
      <UnoALaVez key={vista} rotulo={`Análisis de ${v.nombre.toLowerCase()}`} resultados={[{ nombre: vista === "agua" ? "Cumplimiento por punto" : "Resultado general", icono: v.nombre, contenido: general }, ...extras]} />
    ) : (
      general
    )}
    {vista === "relieve" && (
      <UnoALaVez
        rotulo="Resultados de la ficha"
        resultados={porMateria([
          { nombre: "Situación por tema", icono: "Interpretación", contenido: <ResumenTemas pasado={pasado} lugar={lugar} periodo={fechas.relieve} temas={temas} alAbrir={(k) => { verTema(k); marco.current?.scrollIntoView({ behavior: "smooth" }); }} /> },
          { nombre: "Estado por municipio", icono: "Municipio", contenido: <PanoramaTabla p={{ total, municipios, periodo, textoPeriodo: fechas.relieve, rangoAgua, rangoLluvia, lluviaPedida, rangoIncendios }} vista={vista} elegido={elegido} alElegir={elegir} /> },
          { nombre: "Interpretación de los datos", icono: "Interpretación", contenido: <InterpretacionLugar lugar={lugar} lecturas={interpretaciones[elegido ?? ""]} fechas={fechas} /> },
          { nombre: "Cumplimiento por punto", icono: "Objetivos de calidad", contenido: <CumplimientoPuntos lugar={lugar} municipio={elegido} evaluados={evaluados} rango={rangoAgua} periodo={periodo} max={elegido ? Infinity : MAX_PUNTOS} /> },
          { nombre: "Carga de materia orgánica (DBO5)", icono: "Carga contaminante", contenido: <CargaLugar parte="comparacion" {...cargaLugar} /> }, { nombre: "Cálculo de la carga de DBO5", icono: "Fórmula", contenido: <CargaLugar parte="calculo" {...cargaLugar} /> },
          { nombre: "Última medición de cada punto", icono: "Último día con datos", contenido: <UltimaMedicion lugar={lugar} puntos={cargaLugar.puntos} /> },
          ...(deSismos ? [{ nombre: "Sismos", icono: "Sismos", contenido: deSismos }] : []),
          ...extras,
        ])}
      />
    )}
    {sustentos[vista] && (
      <div data-sustento>
      <Plegado opcional titulo={`Sustento técnico${vista === "relieve" ? "" : ` de ${v.nombre.toLowerCase()}`}: ${interno ? "tablas, campos, fórmulas" : "datos, fórmulas"} y entidades de origen`}>
        {sustentos[vista]}
      </Plegado>
      </div>
    )}
    </div>
    </>
  );
}
