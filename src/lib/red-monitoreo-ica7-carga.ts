import { db } from "@/lib/db";
import { ica7, type VariablesIca7 } from "@/lib/red-monitoreo-ica7";

const PARAMETRO_DE: Record<keyof VariablesIca7, string> = {
  saturacion: "SATURACION",
  sst: "SOLIDOSSUSPENDIDOS",
  dqo: "DQO",
  conductividad: "CONDUCTIVIDAD",
  nitrogeno: "NITROGENOTOTAL",
  fosforo: "FOSFOROTOTAL",
  ph: "PH",
  coliformes: "COLIFORMESFECALES",
};

/** Calcula de nuevo el ICA7 de todas las muestras de corrientes. Solo quedan los días con las siete variables. */
export async function calcularIca7Red(): Promise<number> {
  const variables = Object.entries(PARAMETRO_DE) as [keyof VariablesIca7, string][];
  const muestras = await db.$queryRaw<{ estacionId: string; fecha: string; valores: Record<string, number> }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, json_object_agg("parametro", "valor") AS valores FROM "MonitoreoDato"
    WHERE "estacionId" LIKE 'MDC:%' AND "parametro" = ANY(${Object.values(PARAMETRO_DE)}::text[])
    GROUP BY "estacionId", "fecha" HAVING count(*) = ${variables.length}`;
  const indices = muestras.flatMap(({ estacionId, fecha, valores }) => {
    const valor = ica7(Object.fromEntries(variables.map(([v, p]) => [v, valores[p]])) as VariablesIca7);
    return valor === null ? [] : [{ estacionId, fecha, valor: Math.round(valor * 1000) / 1000 }];
  });
  await db.$transaction([
    db.monitoreoDato.deleteMany({ where: { parametro: "ICA7" } }),
    db.$executeRaw`
      INSERT INTO "MonitoreoDato" ("estacionId", "parametro", "fecha", "valor", "menorQue")
      SELECT e, 'ICA7', f, v, false FROM unnest(
        ${indices.map((i) => i.estacionId)}::text[], ${indices.map((i) => i.fecha)}::date[], ${indices.map((i) => i.valor)}::float8[]) AS t(e, f, v)`,
  ]);
  return indices.length;
}
