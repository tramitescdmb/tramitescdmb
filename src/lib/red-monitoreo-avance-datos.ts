import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { Rango } from "@/lib/red-monitoreo";
import { ACTUAL, contarPeriodos, type Avance } from "@/lib/red-monitoreo-avance";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { codigoPunto, corrienteDe, tramoDe } from "@/lib/red-monitoreo-rios";

const ANIOS = 10;

const leer = unstable_cache(
  async (desde: string | null, hasta: string | null): Promise<Avance> => {
    const { estaciones } = await catalogoRed();
    const conObjetivo = estaciones.filter((e) => e.red === "MDC" && e.latitud !== null && e.longitud !== null && tramoDe(codigoPunto(e.codigo)));
    const parametros = [...new Set(conObjetivo.flatMap((e) => Object.keys(tramoDe(codigoPunto(e.codigo))!.objetivos)))];
    const datos = (await db.monitoreoDato.findMany({
      where: { estacionId: { in: conObjetivo.map((e) => e.id) }, parametro: { in: parametros }, ...(hasta && { fecha: { lte: new Date(hasta) } }) },
      select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true },
    })).map((d) => ({ ...d, fecha: d.fecha.toISOString().slice(0, 10) }));
    // Sin periodo, lo actual es el último año con muestras: se compara un año con otro.
    const ultimo = datos.reduce((m, d) => (d.fecha > m ? d.fecha : m), "").slice(0, 4);
    const ahora: Rango = desde && hasta ? { desde, hasta } : { desde: `${ultimo}-01-01`, hasta: `${ultimo}-12-31` };
    const anios = [...new Set(datos.map((d) => d.fecha.slice(0, 4)))].filter((a) => a < ahora.desde.slice(0, 4)).sort().slice(-ANIOS);
    const porEstacion = Map.groupBy(datos, (d) => d.estacionId);
    const entero = ahora.desde.endsWith("-01-01") && ahora.hasta === `${ahora.desde.slice(0, 4)}-12-31`;
    return {
      anios,
      actual: entero ? ahora.desde.slice(0, 4) : intervalo(ahora.desde, ahora.hasta),
      puntos: conObjetivo.flatMap((e) => {
        const codigo = codigoPunto(e.codigo);
        const periodos = contarPeriodos(codigo, (porEstacion.get(e.id) ?? []).map((d) => ({ ...d, periodos: [...(anios.includes(d.fecha.slice(0, 4)) ? [d.fecha.slice(0, 4)] : []), ...(d.fecha >= ahora.desde && d.fecha <= ahora.hasta ? [ACTUAL] : [])] })));
        return periodos[ACTUAL] ? [{ id: e.id, codigo, nombre: e.nombre, municipio: municipioEstacion(e), lat: e.latitud!, lon: e.longitud!, corriente: corrienteDe(codigo).nombre, periodos }] : [];
      }),
    };
  },
  ["red-monitoreo-avance-1"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** El cumplimiento de cada punto en el periodo y en cada año anterior. */
export const avanceAgua = (periodo: Rango | null) => leer(periodo?.desde ?? null, periodo?.hasta ?? null);
