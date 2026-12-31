import { partes, type Partes } from "@/lib/red-monitoreo-partes";
import { distanciaM } from "@/lib/negocios-verdes-medir";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { lista, plural } from "@/lib/red-monitoreo-formato";

/** Cruce de la carga contaminante con los trámites ambientales resueltos que quedan cerca de cada punto. */

export const CLASES = {
  vertimiento: { nombre: "Vertimientos", uno: "vertimiento", varios: "vertimientos", color: "#c2410c" },
  concesion: { nombre: "Concesiones de aguas", uno: "concesión de aguas", varios: "concesiones de aguas", color: "#1d6fb8" },
  cauce: { nombre: "Ocupación de cauce", uno: "ocupación de cauce", varios: "ocupaciones de cauce", color: "#7c4d9e" },
  otro: { nombre: "Otros trámites", uno: "trámite de otro tipo", varios: "trámites de otros tipos", color: "#57534e" },
} as const;
export type Clase = keyof typeof CLASES;
export const ORDEN = Object.keys(CLASES) as Clase[];

/** Un trámite resuelto con ubicación. Sin nombre del titular ni descripción del proyecto, que suele traerlo. */
export type Permiso = { clave: string; clase: Clase; tipo: string; numero: string; estado: string | null; fecha: string | null; lat: number; lon: number; enlace: string; visita: boolean; /** Null en los cascos urbanos y donde la capa del DANE no tiene vereda. */ vereda: string | null };
export type Permisos = { permisos: Permiso[]; /** Resueltos en SINCA 1.0, con o sin ubicación. */ total: number };

export function claseDe(tipo: string): Clase {
  const t = tipo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/vertimient/.test(t)) return "vertimiento";
  if (/concesi/.test(t) && !/forestal|minera/.test(t)) return "concesion";
  if (/cauce|lecho/.test(t)) return "cauce";
  return "otro";
}

/** La resolución que niega o cierra sin otorgar no autoriza a captar ni a descargar. */
const SIN_PERMISO = /nega|desist|rechaz/i;
type Fila = { clave: string; tipo: string; numero: string; estado: string | null; fecha: string | null; lat: number; lon: number; enlace: string; vereda?: string | null };
/** Junta las dos fuentes de coordenadas de SINCA 1.0. La de la visita manda: es la que se tomó en el sitio. Solo entran los que tienen resolución. */
export function unirPermisos(visitas: Fila[], solicitudes: Fila[], tramites: Fila[] = []): Permiso[] {
  const conResolucion = (f: Fila) => f.numero.startsWith("Res. ") && !SIN_PERMISO.test(f.estado ?? "");
  const permiso = ({ clave, tipo, numero, estado, fecha, lat, lon, enlace, vereda = null }: Fila, visita: boolean): Permiso => ({ clave, clase: claseDe(tipo), tipo, numero, estado, fecha, lat, lon, enlace, visita, vereda });
  const deVisita = visitas.filter(conResolucion);
  const ya = new Set(deVisita.map((f) => f.clave));
  return [...deVisita.map((f) => permiso(f, true)), ...solicitudes.filter((f) => conResolucion(f) && !ya.has(f.clave)).map((f) => permiso(f, false)), ...tramites.map((f) => permiso(f, false))];
}

export const RADIOS = [1, 2, 5] as const;
export type Radio = (typeof RADIOS)[number];
export type Cercano = Permiso & { metros: number };
/** Los que quedan a `km` o menos en línea recta, del más cercano al más lejano. */
export const cercanos = (p: { lat: number; lon: number }, permisos: Permiso[], km: number): Cercano[] =>
  permisos.map((x) => ({ ...x, metros: distanciaM([p.lat, p.lon], [x.lat, x.lon]) })).filter((x) => x.metros <= km * 1000).sort((a, b) => a.metros - b.metros);

export const contar = (xs: Permiso[]) => ORDEN.map((clase) => ({ clase, n: xs.filter((x) => x.clase === clase).length })).filter((x) => x.n);

export type PuntoCruce = { codigo: string; lugar: string; lat: number; lon: number; kg: number; admite: number | null; menorQue?: boolean };

/** Lo que conviene revisar primero: los vertimientos, que son los que descargan; en cada tipo, del más cercano al más lejano. */
export const porRevisar = (cerca: Cercano[]) => cerca.toSorted((a, b) => Number(b.clase === "vertimiento") - Number(a.clase === "vertimiento") || a.metros - b.metros);

/** De mayor a menor exceso de carga; al final, los puntos sin objetivo comparable. */
export const porExceso = <T extends { kg: number; admite: number | null }>(puntos: T[]): T[] => {
  const exceso = (p: T) => (p.admite === null ? -Infinity : p.kg - p.admite);
  return puntos.toSorted((a, b) => Number(b.admite !== null) - Number(a.admite !== null) || (a.admite === null ? 0 : exceso(b) - exceso(a)) || b.kg - a.kg);
};

export const textoDistancia = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} km`);

export function interpretarCruce(p: PuntoCruce, cerca: Permiso[], km: number, conExceso = true): Partes {
  const n = (c: Clase) => cerca.filter((x) => x.clase === c).length;
  const sobra = p.admite !== null && p.kg > p.admite ? p.kg - p.admite : 0;
  const tramites = cerca.length
    ? `Trámites con resolución a ${km} km o menos: ${lista(contar(cerca).map(({ clase, n }) => plural(n, CLASES[clase].uno, CLASES[clase].varios)))}.`
    : `Sin trámites con resolución registrados a ${km} km o menos.`;
  const resultado = `${tramites}${sobra && conExceso ? ` Exceso de carga: ${kilos(sobra)} kg/día.` : !sobra && conExceso && p.admite !== null ? " El punto no presenta exceso de carga." : ""}`;
  const captan = n("concesion") ? ` ${n("concesion") === 1 ? "La concesión de aguas de la zona capta" : `Las ${n("concesion")} concesiones de aguas de la zona captan`} agua que puede no cumplir el objetivo de calidad; por esta razón, se compara el uso autorizado con la calidad medida.` : "";
  if (sobra)
    return n("vertimiento")
      ? partes(
          resultado,
          "Por lo anterior, los vertimientos registrados son lo primero que se debe contrastar con el exceso de carga.",
          `En consecuencia, se recomienda verificar ${n("vertimiento") === 1 ? "el vertimiento registrado: si cumple lo autorizado y si descarga" : `los ${n("vertimiento")} vertimientos registrados: si cumplen lo autorizado y si descargan`} aguas arriba del punto.${captan}`,
        )
      : partes(resultado, "Por lo anterior, no hay un vertimiento registrado en ese radio que se relacione con el exceso de carga.", `En consecuencia, el origen de la carga se determina en visita técnica.${captan}`);
  return partes(
    resultado,
    !cerca.length
      ? "Por lo anterior, no hay expedientes cercanos por revisar."
      : n("concesion") && !n("vertimiento")
        ? "Por lo anterior, entre los trámites cercanos no hay permisos de vertimiento; la concesión autoriza la captación de agua, no la descarga."
        : "Por lo anterior, hay actividades con trámite cerca del punto, sin que la cercanía demuestre que aporten carga.",
    "En consecuencia, no se requiere una revisión prioritaria de expedientes para este punto.",
  );
}
