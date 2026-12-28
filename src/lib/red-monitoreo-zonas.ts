import { distanciaM } from "@/lib/negocios-verdes-medir";
import { cercanos, porExceso, porRevisar, type Cercano, type Permiso, type PuntoCruce, type Radio } from "@/lib/red-monitoreo-cruce";
import { lista } from "@/lib/red-monitoreo-formato";

/** Zonas por visitar: los puntos donde sobra carga que caben en una misma salida de campo, con sus trámites. */

/** Kilómetros entre el punto de mayor exceso de la zona y los demás. */
export const RADIO_ZONA = 5;
export type PuntoZona = PuntoCruce & { id: string; corriente: string; municipio: string | null; vereda: string | null; exceso: number };
/** `puntos` va de mayor a menor exceso: el primero le da el lugar a la zona. */
export type Zona = { n: number; puntos: PuntoZona[] };

/** Toma el punto con mayor exceso, le une los que tiene a 5 km o menos y repite con los que quedan. */
export function zonasPorVisitar(puntos: Omit<PuntoZona, "exceso">[]): Zona[] {
  let quedan: PuntoZona[] = porExceso(puntos.flatMap((p) => (p.admite !== null && p.kg > p.admite ? [{ ...p, exceso: p.kg - p.admite }] : [])));
  const zonas: Zona[] = [];
  while (quedan.length) {
    const centro = quedan[0];
    const dentro = (p: PuntoZona) => distanciaM([centro.lat, centro.lon], [p.lat, p.lon]) <= RADIO_ZONA * 1000;
    zonas.push({ n: zonas.length + 1, puntos: quedan.filter(dentro) });
    quedan = quedan.filter((p) => !dentro(p));
  }
  return zonas;
}

/** Los trámites a `km` o menos de algún punto de la zona, cada uno una vez y con la distancia a su punto más cercano. */
export function tramitesDeZona({ puntos }: Zona, permisos: Permiso[], km: Radio): Cercano[] {
  const cerca = new Map<string, Cercano>();
  for (const p of puntos) for (const x of cercanos(p, permisos, km)) if (x.metros < (cerca.get(x.clave)?.metros ?? Infinity)) cerca.set(x.clave, x);
  return porRevisar([...cerca.values()]);
}

const unicos = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))];
export const lugaresDeZona = ({ puntos }: Zona) => ({ municipios: unicos(puntos.map((p) => p.municipio)), corrientes: unicos(puntos.map((p) => p.corriente)) });

/** Veredas de los puntos y de los vertimientos: donde hay que ir. Sin las de las concesiones, que serían demasiadas. */
export const veredasDeZona = ({ puntos }: Zona, tramites: Permiso[]) => unicos([...puntos.map((p) => p.vereda), ...tramites.filter((x) => x.clase === "vertimiento").map((x) => x.vereda)]).sort((a, b) => a.localeCompare(b, "es"));

export function interpretarZona(z: Zona, tramites: Permiso[] | null, km: number): string {
  const [mayor] = z.puntos;
  const vertimientos = tramites?.filter((x) => x.clase === "vertimiento").length;
  const visita = `Una salida cubre ${z.puntos.length === 1 ? `el punto ${mayor.codigo}` : `${z.puntos.length} puntos: ${lista(z.puntos.map((p) => p.codigo))}`}.`;
  if (vertimientos === undefined) return `${visita} Conviene empezar por ${mayor.codigo}, el de mayor exceso.`;
  return `${visita} ${vertimientos ? `Hay ${vertimientos} ${vertimientos === 1 ? "vertimiento con resolución" : "vertimientos con resolución"} a ${km} km o menos: conviene verificar primero el más cercano a ${mayor.codigo}.` : `No hay vertimientos con resolución a ${km} km o menos: conviene buscar descargas sin permiso aguas arriba de ${mayor.codigo}.`}`;
}
