import { db } from "@/lib/db";
import { diasEntre, FRACCION_MES, HORAS_MINIMAS, sumarDias, type Rango } from "@/lib/red-monitoreo";
import type { Consulta, SerieDisponible } from "@/lib/red-monitoreo-datos";
import { esContinua } from "@/lib/red-monitoreo-analisis";
import { mismoPeriodo } from "@/lib/red-monitoreo-informe";

/** Estadísticos de una estación en el periodo. En las series continuas, solo días válidos. */
export type ResumenSerie = {
  estacionId: string;
  n: number;
  media: number;
  mediana: number;
  suma: number;
  minimo: number;
  maximo: number;
  fechaMinimo: string;
  fechaMaximo: string;
  /** Días sobre el límite de la norma; 0 si el parámetro no tiene. */
  sobre: number;
  /** Días con 1 mm o más; solo tiene sentido en la precipitación. */
  conLluvia: number;
  menorQue: number;
};

export async function resumirPeriodo(c: Consulta, rango: Rango = c): Promise<ResumenSerie[]> {
  const ids = c.elegidas.map((e) => e.id);
  if (ids.length === 0) return [];
  return db.$queryRaw<ResumenSerie[]>`
    SELECT "estacionId", count(*)::int AS n, avg("valor")::float8 AS media, sum("valor")::float8 AS suma,
      (percentile_cont(0.5) WITHIN GROUP (ORDER BY "valor"))::float8 AS mediana,
      min("valor")::float8 AS minimo, max("valor")::float8 AS maximo,
      to_char((array_agg("fecha" ORDER BY "valor", "fecha"))[1], 'YYYY-MM-DD') AS "fechaMinimo",
      to_char((array_agg("fecha" ORDER BY "valor" DESC, "fecha"))[1], 'YYYY-MM-DD') AS "fechaMaximo",
      count(*) FILTER (WHERE "valor" > ${c.parametro.limite?.valor ?? null}::float8)::int AS sobre,
      count(*) FILTER (WHERE "valor" >= 1)::int AS "conLluvia",
      count(*) FILTER (WHERE "menorQue")::int AS "menorQue"
    FROM "MonitoreoDato"
    WHERE "parametro" = ${c.parametro.codigo} AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1`;
}

export type CambioAnual = { estacionId: string; antes: number; ahora: number };

/** Media del periodo frente a la del mismo periodo del año anterior, en las estaciones con el 75 % de los días en ambos. */
export async function cambioAnual(c: Consulta, actual: ResumenSerie[]): Promise<CambioAnual[]> {
  const total = diasEntre(c.desde, c.hasta);
  if (!esContinua(c.red, c.parametro.codigo) || total > 366) return [];
  const previo = mismoPeriodo(c, 1);
  const antes = new Map((await resumirPeriodo(c, previo)).map((r) => [r.estacionId, r]));
  return actual.flatMap((r) => {
    const a = antes.get(r.estacionId);
    if (!a || r.n < total * FRACCION_MES || a.n < diasEntre(previo.desde, previo.hasta) * FRACCION_MES) return [];
    return [{ estacionId: r.estacionId, antes: c.parametro.acumulado ? a.suma : a.media, ahora: c.parametro.acumulado ? r.suma : r.media }];
  });
}

export type Continuidad = { estacionId: string; parciales: number; interrupcion: (Rango & { dias: number }) | null };

/** La interrupción más larga entre días válidos, contando los extremos del periodo, y los días con menos de 18 horas. */
export async function continuidad(parametro: string, series: SerieDisponible[], rango: Rango): Promise<Continuidad[]> {
  const ids = series.map((s) => s.estacionId);
  const [huecos, parciales] = await Promise.all([
    db.$queryRaw<{ estacionId: string; previa: string | null; fecha: string; ultima: boolean }[]>`
      SELECT "estacionId", to_char(previa, 'YYYY-MM-DD') AS previa, to_char("fecha", 'YYYY-MM-DD') AS fecha, siguiente IS NULL AS ultima FROM (
        SELECT "estacionId", "fecha"::date AS "fecha", lag("fecha"::date) OVER w AS previa, lead("fecha"::date) OVER w AS siguiente FROM "MonitoreoDato"
        WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[])
          AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
        WINDOW w AS (PARTITION BY "estacionId" ORDER BY "fecha")
      ) t WHERE previa IS NULL OR siguiente IS NULL OR "fecha" - previa > 1`,
    db.$queryRaw<{ estacionId: string; n: number }[]>`
      SELECT "estacionId", count(*)::int AS n FROM "MonitoreoDato"
      WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[])
        AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND "horas" < ${HORAS_MINIMAS}
      GROUP BY 1`,
  ]);
  return series.map((s) => {
    const inicio = s.desde > rango.desde ? s.desde : rango.desde;
    const propios = huecos.filter((h) => h.estacionId === s.estacionId);
    const tramos: Rango[] = propios.length === 0 ? [{ desde: inicio, hasta: rango.hasta }] : [];
    for (const h of propios) {
      tramos.push({ desde: h.previa ? sumarDias(h.previa, 1) : inicio, hasta: sumarDias(h.fecha, -1) });
      if (h.ultima) tramos.push({ desde: sumarDias(h.fecha, 1), hasta: rango.hasta });
    }
    const medidos = tramos.filter((t) => t.desde <= t.hasta).map((t) => ({ ...t, dias: diasEntre(t.desde, t.hasta) }));
    return {
      estacionId: s.estacionId,
      parciales: parciales.find((p) => p.estacionId === s.estacionId)?.n ?? 0,
      interrupcion: medidos.length ? medidos.reduce((m, t) => (t.dias > m.dias ? t : m)) : null,
    };
  });
}
