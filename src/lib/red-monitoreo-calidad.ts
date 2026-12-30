import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CONTAMINANTES_AIRE, MOTIVO_CERO, type Rango } from "@/lib/red-monitoreo";
import { ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { DIAS_REPETIDOS, reunirRepetidas, type RachaRepetida, type SerieRepetida } from "@/lib/red-monitoreo-repetidas";

/** Valores distintos que debe tener un tramo repetido, para no señalar los que se quedan fijos. */
const VALORES_DISTINTOS = 3;
const COMPARADOS = [...CONTAMINANTES_AIRE, "TEMP", "HUMR"];

/** Tramos en que dos estaciones automáticas tienen exactamente los mismos valores diarios. Dos equipos en sitios distintos no pueden medir lo mismo. */
async function consultarRepetidas(): Promise<SerieRepetida[]> {
  const rachas = await db.$queryRaw<RachaRepetida[]>`
    WITH d AS (
      SELECT "estacionId" AS e, "parametro" AS p, "fecha" AS f, "valor" AS v FROM "MonitoreoDato"
      WHERE "estacionId" LIKE 'AIRE:%' AND "parametro" = ANY(${COMPARADOS}::text[])
    ), c AS (
      SELECT a.e AS a, b.e AS b, a.p, a.f, a.v, a.v = b.v AS igual FROM d a JOIN d b ON b.p = a.p AND b.f = a.f AND a.e < b.e
    ), g AS (
      SELECT *, row_number() OVER (PARTITION BY a, b, p ORDER BY f) - row_number() OVER (PARTITION BY a, b, p, igual ORDER BY f) AS isla FROM c
    )
    SELECT a, b, p AS parametro, to_char(min(f), 'YYYY-MM-DD') AS desde, to_char(max(f), 'YYYY-MM-DD') AS hasta, count(*)::int AS dias
    FROM g WHERE igual GROUP BY a, b, p, isla HAVING count(*) >= ${DIAS_REPETIDOS} AND count(DISTINCT v) >= ${VALORES_DISTINTOS}`;
  return reunirRepetidas(rachas);
}

export const seriesRepetidas = unstable_cache(consultarRepetidas, ["red-monitoreo-repetidas-1"], { revalidate: 3600, tags: [ETIQUETA_CACHE] });
/** Sin la copia guardada: al terminar una sincronización se necesita lo que acaba de llegar. */
export const revisarRepetidas = consultarRepetidas;

/** Lo repetido que toca las fechas de una consulta, en sus parámetros y estaciones. Con `null`, en todos. */
export async function repetidasDe({ desde, hasta }: Rango, parametros: string[] | null, ids: string[] | null): Promise<SerieRepetida[]> {
  const estaciones = ids && new Set(ids);
  return (await seriesRepetidas()).filter((r) => (!estaciones || estaciones.has(r.a) || estaciones.has(r.b)) && r.desde <= hasta && r.hasta >= desde && (!parametros || r.parametros.some((p) => parametros.includes(p))));
}

/**
 * Un promedio de 24 horas de exactamente cero no es una medición de un contaminante: es un equipo que no midió.
 * Sale de los datos y queda en la lista de registros no cargados, con su valor y el motivo. La base institucional no se toca.
 */
export async function retirarCeros(): Promise<number> {
  const [, retirados] = await db.$transaction([
    db.$executeRaw`
      INSERT INTO "MonitoreoRechazo" ("estacionId", "parametro", "fecha", "valor", "motivo")
      SELECT "estacionId", "parametro", to_char("fecha", 'YYYY-MM-DD'), '0', ${MOTIVO_CERO} FROM "MonitoreoDato"
      WHERE "estacionId" LIKE 'AIRE:%' AND "parametro" = ANY(${CONTAMINANTES_AIRE}::text[]) AND "valor" = 0
      ON CONFLICT ("estacionId", "parametro", "fecha") DO UPDATE SET "valor" = EXCLUDED."valor", "motivo" = EXCLUDED."motivo", "updatedAt" = now()`,
    db.$executeRaw`DELETE FROM "MonitoreoDato" WHERE "estacionId" LIKE 'AIRE:%' AND "parametro" = ANY(${CONTAMINANTES_AIRE}::text[]) AND "valor" = 0`,
  ]);
  return retirados;
}
