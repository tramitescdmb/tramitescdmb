import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { sumarDias, type Rango } from "@/lib/red-monitoreo";
import { cargaAdmisible, corrientesConCarga, muestrasCarga, PARAMETROS_CARGA, recorridoCargas, repeticiones, type Admisible, type ParametroCarga, type PuntoCarga, type Repeticion, type TramoCarga } from "@/lib/red-monitoreo-cargas";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { DIAS_AGUA } from "@/lib/red-monitoreo-panorama";
import { codigoPunto } from "@/lib/red-monitoreo-rios";

/** Una corriente con la carga de cada punto, de aguas arriba a aguas abajo. `mayor` es la posición del tramo de mayor aumento. */
export type Recorrido = { clave: string; nombre: string; puntos: PuntoCarga[]; tramos: TramoCarga[]; mayor: number | null; admisibles: Admisible[]; repetidos: Repeticion[]; municipios: Record<string, string | null> };
export type Recorridos = Record<ParametroCarga, Recorrido[]>;

const leer = unstable_cache(
  async (desde: string | null, hasta: string | null): Promise<Recorridos> => {
    const { estaciones, series } = await catalogoRed();
    const agua = new Map(estaciones.filter((e) => e.red === "MDC").map((e) => [e.id, { codigo: codigoPunto(e.codigo), municipio: municipioEstacion(e) }]));
    const municipios = new Map([...agua.values()].map((e) => [e.codigo, e.municipio]));
    const datos = await db.monitoreoDato.findMany({
      where: { estacionId: { in: [...agua.keys()] }, parametro: { in: ["CAUDAL", ...PARAMETROS_CARGA] }, ...(desde && hasta && { fecha: { gte: new Date(desde), lte: new Date(hasta) } }) },
      select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true },
    });
    const filas = datos.map((d) => ({ ...d, codigo: agua.get(d.estacionId)!.codigo, fecha: d.fecha.toISOString().slice(0, 10) }));
    // Sin periodo, las mismas fechas del mapa. La repetición entre campañas sí usa todas.
    const ultimo = series.reduce((m, s) => (s.parametro === "ICA7" && s.hasta > m ? s.hasta : m), "");
    const inicio = desde ?? (ultimo ? sumarDias(ultimo, 1 - DIAS_AGUA) : "");
    return Object.fromEntries(PARAMETROS_CARGA.map((parametro) => {
      const todas = muestrasCarga(filas, parametro);
      const vigentes = todas.filter((m) => m.fecha >= inicio);
      return [parametro, corrientesConCarga(new Set(vigentes.map((m) => m.codigo))).map((c): Recorrido => {
        const { puntos, tramos, mayor } = recorridoCargas(c.puntos, vigentes);
        return { clave: c.clave, nombre: c.nombre, puntos, tramos, mayor: mayor && tramos.indexOf(mayor), admisibles: cargaAdmisible(puntos, parametro), repetidos: repeticiones(c.puntos, todas).filter((r) => r.veces > 0), municipios: Object.fromEntries(puntos.map((p) => [p.codigo, municipios.get(p.codigo) ?? null])) };
      })];
    })) as Recorridos;
  },
  ["red-monitoreo-recorridos-1"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** La carga de cada corriente con caudal en dos puntos o más, para los cuatro contaminantes. */
export const recorridosCargas = (periodo: Rango | null) => leer(periodo?.desde ?? null, periodo?.hasta ?? null);
