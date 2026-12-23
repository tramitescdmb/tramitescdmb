import { db } from "@/lib/db";
import { ica7 } from "@/lib/red-monitoreo-ica7";
import { icomi, icomo, icosus } from "@/lib/red-monitoreo-ico";

type Muestra = Record<string, number | undefined>;

const INDICES: Record<string, (m: Muestra) => number | null> = {
  ICA7: (m) =>
    ica7({
      saturacion: m.SATURACION ?? null,
      sst: m.SOLIDOSSUSPENDIDOS ?? null,
      dqo: m.DQO ?? null,
      conductividad: m.CONDUCTIVIDAD ?? null,
      nitrogeno: m.NITROGENOTOTAL ?? null,
      fosforo: m.FOSFOROTOTAL ?? null,
      ph: m.PH ?? null,
      coliformes: m.COLIFORMESFECALES ?? null,
    }),
  ICOMI: (m) => icomi(m.CONDUCTIVIDAD ?? null, m.DUREZA ?? null, m.ALCALINIDAD ?? null),
  ICOMO: (m) => icomo(m.DBO5 ?? null, m.COLIFORMESTOTALES ?? null, m.SATURACION ?? null),
  ICOSUS: (m) => icosus(m.SOLIDOSSUSPENDIDOS ?? null),
};
/** Los parámetros que el SIC calcula y guarda junto a los medidos. */
export const CODIGOS_INDICE = Object.keys(INDICES);
const VARIABLES = ["SATURACION", "SOLIDOSSUSPENDIDOS", "DQO", "DBO5", "CONDUCTIVIDAD", "NITROGENOTOTAL", "FOSFOROTOTAL", "PH", "COLIFORMESFECALES", "COLIFORMESTOTALES", "DUREZA", "ALCALINIDAD"];

/** Calcula de nuevo los índices de todas las muestras de corrientes. Cada índice queda solo en los días con todas sus variables. */
export async function calcularIndicesRed(): Promise<number> {
  const muestras = await db.$queryRaw<{ estacionId: string; fecha: string; valores: Muestra }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, json_object_agg("parametro", "valor") AS valores FROM "MonitoreoDato"
    WHERE "estacionId" LIKE 'MDC:%' AND "parametro" = ANY(${VARIABLES}::text[])
    GROUP BY "estacionId", "fecha"`;
  const indices = muestras.flatMap(({ estacionId, fecha, valores }) =>
    Object.entries(INDICES).flatMap(([parametro, calcular]) => {
      const valor = calcular(valores);
      return valor === null ? [] : [{ estacionId, parametro, fecha, valor: Math.round(valor * 1000) / 1000 }];
    }),
  );
  await db.$transaction([
    db.monitoreoDato.deleteMany({ where: { parametro: { in: Object.keys(INDICES) } } }),
    db.$executeRaw`
      INSERT INTO "MonitoreoDato" ("estacionId", "parametro", "fecha", "valor", "menorQue")
      SELECT e, p, f, v, false FROM unnest(
        ${indices.map((i) => i.estacionId)}::text[], ${indices.map((i) => i.parametro)}::text[], ${indices.map((i) => i.fecha)}::date[], ${indices.map((i) => i.valor)}::float8[]) AS t(e, p, f, v)`,
  ]);
  return indices.length;
}
