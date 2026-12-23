import { db } from "@/lib/db";
import { pearson } from "@/lib/red-monitoreo-asociacion";
import { probabilidad, rangos } from "@/lib/red-monitoreo-estadistica";
import { cantidadDe, mismaCampania, REDUCIBLES, VARIABLES_SIMULADOR, type Enlace, type Enlaces, type Muestra, type Reducible, type Valores } from "@/lib/red-monitoreo-simulador";

export const MINIMO_CAMPANIAS = 8;
export const RHO_TRASLADO = 0.3;

/** Correlación de Spearman entre dos puntos seguidos, con las campañas en que se midieron los dos. */
export function enlazar(a: Muestra[], b: Muestra[], clave: Reducible): Enlace | undefined {
  const pares = mismaCampania(a, b).flatMap(([x, y]) => {
    const [u, v] = [cantidadDe(clave, x.valores), cantidadDe(clave, y.valores)];
    return u === undefined || v === undefined ? [] : [[u, v]];
  });
  if (pares.length < MINIMO_CAMPANIAS) return undefined;
  const rho = pearson(rangos(pares.map((x) => x[0])).r, rangos(pares.map((x) => x[1])).r);
  const p = probabilidad(Math.atanh(Math.max(-0.999, Math.min(0.999, rho))) * Math.sqrt((pares.length - 3) / 1.06));
  return { rho, n: pares.length, p, comprobada: rho >= RHO_TRASLADO && p < 0.05 };
}

/** Todas las muestras de los puntos de una corriente y la relación entre cada punto y el siguiente. */
export async function datosSimulador(ids: string[]): Promise<{ muestras: Map<string, Muestra[]>; enlazarTodos: (orden: string[]) => Enlaces }> {
  const filas = await db.$queryRaw<{ estacionId: string; fecha: string; valores: Valores }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, json_object_agg("parametro", "valor") AS valores FROM "MonitoreoDato"
    WHERE "estacionId" = ANY(${ids}::text[]) AND "parametro" = ANY(${VARIABLES_SIMULADOR}::text[])
    GROUP BY "estacionId", "fecha" ORDER BY "fecha"`;
  const muestras = Map.groupBy(filas, (f) => f.estacionId) as Map<string, Muestra[]>;
  const enlazarTodos = (orden: string[]): Enlaces =>
    orden.slice(1).map((id, i) =>
      Object.fromEntries(REDUCIBLES.flatMap(({ clave }) => {
        const e = enlazar(muestras.get(orden[i]) ?? [], muestras.get(id) ?? [], clave);
        return e ? [[clave, e]] : [];
      })),
    );
  return { muestras, enlazarTodos };
}
