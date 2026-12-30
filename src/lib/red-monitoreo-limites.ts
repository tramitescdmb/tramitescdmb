import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { FRACCION_MES, HORAS_MINIMAS, parametroDe } from "@/lib/red-monitoreo";
import { ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { diasDelAnio } from "@/lib/red-monitoreo-estadistica";

/** Un nivel máximo permisible: un contaminante en un tiempo de exposición (tabla 1 de la Resolución 2254 de 2017). */
export type Limite = {
  clave: string;
  parametro: string;
  contaminante: string;
  tiempo: string;
  anual: boolean;
  valor: number;
  /** El de la tabla 2, que rige desde el 1 de enero de 2030. Los que no cambian no lo tienen. */
  desde2030?: number;
};

function limite(parametro: string, contaminante: string, anual = false): Limite {
  const p = parametroDe("AIRE", parametro)!;
  return {
    clave: `${parametro}${anual ? "-anual" : ""}`,
    parametro,
    contaminante,
    tiempo: anual ? "anual" : (p.exposicion ?? "24 horas"),
    anual,
    valor: anual ? p.limiteAnual! : p.limite!.valor,
    desde2030: anual ? p.limiteAnual2030 : p.limite2030,
  };
}

export const LIMITES: Limite[] = [
  limite("PM10", "PM10"),
  limite("PM10", "PM10", true),
  limite("PM25", "PM2.5"),
  limite("PM25", "PM2.5", true),
  limite("O38H", "Ozono"),
  limite("SO21H", "SO₂"),
  limite("SO2", "SO₂"),
  limite("NO21H", "NO₂"),
  limite("NO2", "NO₂", true),
  limite("CO1H", "CO"),
  limite("CO8H", "CO"),
];
export const LIMITES_2030 = LIMITES.filter((l) => l.desde2030 !== undefined);

/** La Resolución 2254 rige desde el 1 de enero de 2018 (artículo 26). */
export const PRIMER_ANIO = 2018;
/** Del 1 de enero al 30 de junio de 2018, el material particulado de 24 horas tuvo el límite de la tabla 1 (artículo 2, parágrafo 1). */
const PRIMER_SEMESTRE_2018: Record<string, number> = { PM10: 100, PM25: 50 };

/** Lo medido en un año por una estación en un parámetro. `sobre` y `sobre2030`: días por encima del límite de 1, 8 o 24 horas. */
export type AnioMedido = { estacionId: string; parametro: string; anio: number; n: number; media: number; maximo: number; fechaMaximo: string; sobre: number; sobre2030: number };

export const consultarLimites = unstable_cache(
  async (): Promise<AnioMedido[]> => {
    const parametros = [...new Set(LIMITES.map((l) => l.parametro))];
    const corto = (p: string) => LIMITES.find((l) => l.parametro === p && !l.anual);
    const limites = parametros.map((p) => corto(p)?.valor ?? null);
    const antes = parametros.map((p, i) => PRIMER_SEMESTRE_2018[p] ?? limites[i]);
    const futuros = parametros.map((p) => corto(p)?.desde2030 ?? null);
    // Una hora o un promedio de 8 horas sobre el límite cuenta aunque al día le falten horas: la exposición ya ocurrió.
    const cortas = parametros.map((p) => parametroDe("AIRE", p)!.exposicion !== undefined);
    return db.$queryRaw<AnioMedido[]>`
      SELECT d."estacionId", d."parametro", extract(year FROM d."fecha")::int AS anio, count(*) FILTER (WHERE d."horas" IS NULL OR d."horas" >= ${HORAS_MINIMAS})::int AS n,
        coalesce(avg(d."valor") FILTER (WHERE d."horas" IS NULL OR d."horas" >= ${HORAS_MINIMAS}), avg(d."valor"))::float8 AS media, max(d."valor")::float8 AS maximo,
        to_char((array_agg(d."fecha" ORDER BY d."valor" DESC, d."fecha"))[1], 'YYYY-MM-DD') AS "fechaMaximo",
        count(*) FILTER (WHERE d."valor" > CASE WHEN d."fecha" < '2018-07-01'::date THEN l.antes ELSE l.limite END)::int AS sobre,
        count(*) FILTER (WHERE d."valor" > l.futuro)::int AS "sobre2030"
      FROM "MonitoreoDato" d
      JOIN unnest(${parametros}::text[], ${limites}::float8[], ${antes}::float8[], ${futuros}::float8[], ${cortas}::boolean[]) AS l(parametro, limite, antes, futuro, corta) ON l.parametro = d."parametro"
      WHERE d."estacionId" LIKE 'AIRE:%' AND d."fecha" >= ${`${PRIMER_ANIO}-01-01`}::date AND (d."horas" IS NULL OR d."horas" >= ${HORAS_MINIMAS} OR (l.corta AND d."valor" > least(l.limite, l.futuro)))
      GROUP BY 1, 2, 3`;
  },
  ["red-monitoreo-limites-2"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

export type Resultado = "cumple" | "supera" | "insuficiente";

/**
 * Un límite de 1, 8 o 24 horas se supera con un solo día por encima, aunque falten datos.
 * Para decir que se cumple, y para comparar la media anual, se exige el 75 % de los días del año.
 */
export function evaluar(l: Limite, d: Pick<AnioMedido, "anio" | "n" | "media" | "sobre" | "sobre2030">, con2030 = false): Resultado {
  const suficiente = d.n >= diasDelAnio(d.anio) * FRACCION_MES;
  if (l.anual) return !suficiente ? "insuficiente" : d.media > (con2030 ? l.desde2030! : l.valor) ? "supera" : "cumple";
  return (con2030 ? d.sobre2030 : d.sobre) > 0 ? "supera" : suficiente ? "cumple" : "insuficiente";
}

export type Comparacion = { limite: Limite; dato: AnioMedido; resultado: Resultado; resultado2030: Resultado | null };

/** Cada dato frente a cada límite de su parámetro. */
export function comparar(datos: AnioMedido[]): Comparacion[] {
  return LIMITES.flatMap((limite) =>
    datos.filter((d) => d.parametro === limite.parametro).map((dato) => ({ limite, dato, resultado: evaluar(limite, dato), resultado2030: limite.desde2030 === undefined ? null : evaluar(limite, dato, true) })),
  );
}
