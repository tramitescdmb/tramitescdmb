import { distanciaM } from "@/lib/negocios-verdes-medir";
import { cercanos, contar, CLASES, porRevisar, type Cercano, type Permiso } from "@/lib/red-monitoreo-cruce";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, lista, plural } from "@/lib/red-monitoreo-formato";
import type { Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";

/** Zonas por visitar: los puntos que incumplen, reunidos en salidas de campo, con los trámites que tienen alrededor. */

/** Kilómetros alrededor del punto más crítico. */
export const RADIO_ZONA = 3;

export const NIVELES = {
  alta: { nombre: "Alta", criterio: "Exceso de carga contaminante o menos del 60 % de los resultados cumple", fondo: "#c81e1e", texto: "#ffffff" },
  media: { nombre: "Media", criterio: "Cumple entre el 60 y el 80 % de los resultados", fondo: "#f59e0b", texto: "#1c1917" },
  baja: { nombre: "Baja", criterio: "Cumple el 80 % o más, pero el valor central de un parámetro pasa su objetivo", fondo: "#fde047", texto: "#1c1917" },
} as const;
export type Nivel = keyof typeof NIVELES;
export const ORDEN_NIVEL = Object.keys(NIVELES) as Nivel[];

/** Por debajo de estas partes de resultados que cumplen, la prioridad es alta o media. Son los cortes de color de los objetivos de calidad. */
const [CORTE_ALTA, CORTE_MEDIA] = [0.6, 0.8];

export type PuntoZona = Pick<Prioridad, "id" | "codigo" | "corriente" | "municipio" | "vereda" | "cumplen" | "evaluados" | "peor"> & { lat: number; lon: number; /** kg/día de DBO5 por encima de lo que admite, y la fecha de esa muestra. */ exceso: number; fecha: string | null; nivel: Nivel };
/** `puntos` va del más crítico al menos crítico: el primero le da el lugar y la prioridad a la zona. */
export type Zona = { n: number; id: string; nivel: Nivel; puntos: PuntoZona[] };

const parte = (p: { cumplen: number; evaluados: number }) => p.cumplen / p.evaluados;

/** Los puntos de la jurisdicción que incumplen, con su prioridad. Quedan por fuera los que cumplen el 80 % o más y tienen el valor central de todos sus parámetros dentro del objetivo. */
export function puntosPorVisitar(puntos: PuntoPanorama[], prioridades: Prioridad[]): PuntoZona[] {
  const porId = new Map(puntos.map((p) => [p.id, p]));
  return prioridades
    .flatMap((x): PuntoZona[] => {
      const p = porId.get(x.id);
      if (!x.municipio || x.lat === null || x.lon === null) return [];
      const exceso = p?.carga && p.carga.admite !== null ? Math.max(0, p.carga.kg - p.carga.admite) : 0;
      const nivel: Nivel | null = exceso > 0 || parte(x) < CORTE_ALTA ? "alta" : parte(x) < CORTE_MEDIA ? "media" : x.peor ? "baja" : null;
      return nivel ? [{ id: x.id, codigo: x.codigo, corriente: x.corriente, municipio: x.municipio, vereda: x.vereda, cumplen: x.cumplen, evaluados: x.evaluados, peor: x.peor, lat: x.lat, lon: x.lon, exceso, fecha: exceso > 0 ? p!.carga!.fecha : null, nivel }] : [];
    })
    .sort((a, b) => ORDEN_NIVEL.indexOf(a.nivel) - ORDEN_NIVEL.indexOf(b.nivel) || b.exceso - a.exceso || parte(a) - parte(b));
}

/** Toma el punto más crítico, le une los que tiene a 3 km o menos y repite con los que quedan. */
export function zonasPorVisitar(puntos: PuntoZona[]): Zona[] {
  let quedan = puntos;
  const zonas: Zona[] = [];
  while (quedan.length) {
    const centro = quedan[0];
    const dentro = (p: PuntoZona) => distanciaM([centro.lat, centro.lon], [p.lat, p.lon]) <= RADIO_ZONA * 1000;
    zonas.push({ n: zonas.length + 1, id: centro.id, nivel: centro.nivel, puntos: quedan.filter(dentro) });
    quedan = quedan.filter((p) => !dentro(p));
  }
  return zonas;
}

/** Los trámites con resolución dentro de la zona: primero los vertimientos y, luego, los más cercanos al punto crítico. */
export const tramitesDeZona = ({ puntos: [centro] }: Zona, permisos: Permiso[]): Cercano[] => porRevisar(cercanos(centro, permisos, RADIO_ZONA));

/** Sin trámites en la zona, los más próximos por fuera de ella. */
export const tramitesProximos = ({ puntos: [centro] }: Zona, permisos: Permiso[], n = 3): Cercano[] => cercanos(centro, permisos, Infinity).filter((x) => x.metros > RADIO_ZONA * 1000).slice(0, n);

const unicos = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))];
export const lugarDeZona = ({ puntos }: Zona) => ({ municipio: lista(unicos(puntos.map((p) => p.municipio))), corriente: puntos[0].corriente });
/** Veredas de los puntos y de los vertimientos. */
export const veredasDeZona = ({ puntos }: Zona, tramites: Permiso[]) => unicos([...puntos.map((p) => p.vereda), ...tramites.filter((x) => x.clase === "vertimiento").map((x) => x.vereda)]).sort((a, b) => a.localeCompare(b, "es"));

/** El objetivo de calidad sin signos: «máximo 1.000» en vez de «≤ 1.000». */
export const enPalabras = (objetivo: string) => objetivo.replace("≤", "un máximo de").replace("≥", "un mínimo de");

/** Por qué hay que ir, en una frase corta. */
export function motivo(p: PuntoZona): string {
  const cumple = `Cumple el ${Math.floor(parte(p) * 100)} % de los resultados`;
  if (p.exceso > 0) return `Exceso de ${kilos(p.exceso)} kg/día de DBO5`;
  return p.peor ? `${cumple}. ${p.peor.parametro}: ${numero(p.peor.valor)} frente a ${enPalabras(p.peor.objetivo)} ${p.peor.unidad}`.trim() : cumple;
}

export function interpretarZonas(zonas: Zona[], lugar: string, evaluados: number): string[] {
  if (!evaluados) return [`Ningún punto de ${lugar} tiene muestras con objetivo de calidad en estas fechas: no se puede establecer si hay zonas por visitar.`];
  if (!zonas.length) return [`En ${lugar} ${evaluados === 1 ? "el punto evaluado cumple" : `los ${evaluados} puntos evaluados cumplen`} el 80 % o más de los resultados, sin parámetros por fuera de su objetivo ni exceso de carga. No hay zonas por visitar.`];
  const [primera] = zonas;
  const n = ORDEN_NIVEL.flatMap((k) => { const c = zonas.filter((z) => z.nivel === k).length; return c ? [`${c} de prioridad ${NIVELES[k].nombre.toLowerCase()}`] : []; });
  return [
    `Hay ${plural(zonas.length, "zona", "zonas")} por visitar en ${lugar}: ${lista(n)}.`,
    `La primera es la zona ${primera.n}, ${primera.puntos[0].corriente} en ${lugarDeZona(primera).municipio}. ${motivo(primera.puntos[0])}.`,
  ];
}

export function interpretarZona(z: Zona, tramites: Permiso[] | null): string[] {
  const [centro] = z.puntos;
  const vertimientos = tramites?.filter((x) => x.clase === "vertimiento").length ?? 0;
  return [
    `${centro.codigo} es el punto más crítico. ${motivo(centro)}${centro.fecha ? `, según la muestra del ${fechaTexto(centro.fecha)}. Además, cumple el ${Math.floor(parte(centro) * 100)} % de los resultados del periodo` : ""}.`,
    ...(z.puntos.length > 1 ? [`En la misma salida se cubren también ${lista(z.puntos.slice(1).map((p) => p.codigo))}.`] : []),
    ...(tramites
      ? [tramites.length ? `Dentro de la zona hay ${lista(contar(tramites).map(({ clase, n }) => plural(n, CLASES[clase].uno, CLASES[clase].varios)))} con resolución. ${vertimientos ? "Conviene empezar por los vertimientos." : "Ninguno es un vertimiento: conviene buscar descargas sin permiso."}` : "No hay trámites con resolución ubicados en la zona: conviene buscar descargas sin permiso."]
      : []),
  ];
}
