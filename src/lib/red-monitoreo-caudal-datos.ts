import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { Rango } from "@/lib/red-monitoreo";
import { resumirAforos, type PuntoCaudal } from "@/lib/red-monitoreo-caudal";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { codigoPunto, corrienteDe } from "@/lib/red-monitoreo-rios";

const leer = unstable_cache(
  async (desde: string | null, hasta: string | null): Promise<PuntoCaudal[]> => {
    const { estaciones } = await catalogoRed();
    const deAgua = estaciones.filter((e) => e.red === "MDC" && e.latitud !== null && e.longitud !== null);
    const datos = (await db.monitoreoDato.findMany({
      where: { estacionId: { in: deAgua.map((e) => e.id) }, parametro: "CAUDAL", ...(hasta && { fecha: { lte: new Date(hasta) } }) },
      select: { estacionId: true, fecha: true, valor: true },
    })).map((d) => ({ ...d, fecha: d.fecha.toISOString().slice(0, 10) }));
    const porEstacion = Map.groupBy(datos, (d) => d.estacionId);
    return deAgua.flatMap((e) => {
      const r = resumirAforos(porEstacion.get(e.id) ?? [], desde);
      const codigo = codigoPunto(e.codigo);
      return r ? [{ id: e.id, codigo, nombre: e.nombre, municipio: municipioEstacion(e), lat: e.latitud!, lon: e.longitud!, corriente: corrienteDe(codigo).nombre, ...r }] : [];
    });
  },
  ["red-monitoreo-caudal-1"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** El último aforo de cada punto en el periodo y su caudal habitual, con todos los aforos anteriores. */
export const caudalAgua = (periodo: Rango | null) => leer(periodo?.desde ?? null, periodo?.hasta ?? null);
