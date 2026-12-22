import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { HORAS_MINIMAS, parametroDe, sumarDias, type Parametro, type Red } from "@/lib/red-monitoreo";
import { ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import {
  atipicos,
  categoriaAgua,
  CATEGORIAS_AGUA,
  desviaciones,
  efectoLluvia,
  excedencias,
  mesTipico,
  porDiaSemana,
  porMesYAnio,
  proporcionFina,
  resumirAnio,
  tendencia,
  type Anual,
  type Dia,
  type Tendencia,
} from "@/lib/red-monitoreo-estadistica";

const opciones = { revalidate: 3600, tags: [ETIQUETA_CACHE] };

export const esContinua = (red: Red, parametro: string) => red !== "MDC" && parametro !== "CAUDAL";

async function diasEstacion(estacionId: string, parametro: string): Promise<Dia[]> {
  return db.$queryRaw<Dia[]>`
    SELECT to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
    WHERE "estacionId" = ${estacionId} AND "parametro" = ${parametro} AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    ORDER BY "fecha"`;
}

type FilaAnual = { estacionId: string; anio: number; promedio: number; mediana: number; n: number };

function anuales(filas: FilaAnual[], p: Parametro, continua: boolean): Map<string, Anual[]> {
  const salida = new Map<string, Anual[]>();
  for (const f of filas) {
    const a = resumirAnio(f.anio, f.promedio, f.mediana, f.n, p, continua);
    if (!a) continue;
    const lista = salida.get(f.estacionId);
    if (lista) lista.push(a);
    else salida.set(f.estacionId, [a]);
  }
  return salida;
}

async function filasAnuales(red: Red, parametro: string): Promise<FilaAnual[]> {
  return db.$queryRaw<FilaAnual[]>`
    SELECT "estacionId", extract(year FROM "fecha")::int AS anio, avg("valor")::float8 AS promedio,
      (percentile_cont(0.5) WITHIN GROUP (ORDER BY "valor"))::float8 AS mediana, count(*)::int AS n
    FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" LIKE ${`${red}:%`} AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2 ORDER BY 1, 2`;
}

export type Comparada = { estacionId: string; ultimo: Anual; anios: number; tendencia: Tendencia | null };

export const compararEstaciones = unstable_cache(
  async (red: Red, parametro: string): Promise<Comparada[]> => {
    const p = parametroDe(red, parametro)!;
    const porEstacion = anuales(await filasAnuales(red, parametro), p, esContinua(red, parametro));
    const todas = [...porEstacion].map(([estacionId, xs]) => ({ estacionId, ultimo: xs[xs.length - 1], anios: xs.length, tendencia: tendencia(xs) }));
    const reciente = Math.max(...todas.map((e) => e.ultimo.anio));
    return todas.filter((e) => e.ultimo.anio >= reciente - 5).sort((a, b) => b.ultimo.valor - a.ultimo.valor);
  },
  ["red-monitoreo-comparar"],
  opciones,
);

export const minarEstacion = unstable_cache(
  async (red: Red, estacionId: string, parametro: string, ultimosAnios: number) => {
    const p = parametroDe(red, parametro)!;
    const continua = esContinua(red, parametro);
    const particulas = red === "AIRE" && (parametro === "PM25" || parametro === "PM10");
    const [todos, lluvia, pareja] = await Promise.all([
      diasEstacion(estacionId, parametro),
      particulas ? diasEstacion(estacionId, "PRECIP") : [],
      particulas ? diasEstacion(estacionId, parametro === "PM25" ? "PM10" : "PM25") : [],
    ]);
    const final = todos[todos.length - 1]?.fecha;
    const inicio = final && ultimosAnios > 0 ? `${Number(final.slice(0, 4)) - ultimosAnios + 1}-01-01` : "";
    const dias = todos.filter((d) => d.fecha >= inicio);
    const porAnio = new Map<number, number[]>();
    for (const d of dias) {
      const a = Number(d.fecha.slice(0, 4));
      const g = porAnio.get(a);
      if (g) g.push(d.valor);
      else porAnio.set(a, [d.valor]);
    }
    const filas = [...porAnio].map(([anio, xs]) => {
      const orden = [...xs].sort((a, b) => a - b);
      const m = Math.floor(orden.length / 2);
      return { estacionId, anio, promedio: xs.reduce((s, x) => s + x, 0) / xs.length, mediana: orden.length % 2 ? orden[m] : (orden[m - 1] + orden[m]) / 2, n: xs.length };
    });
    const anios = anuales(filas, p, continua).get(estacionId) ?? [];
    const meses = continua ? porMesYAnio(dias, p) : new Map<number, (number | null)[]>();
    const raros = p.acumulado ? [] : atipicos(dias, dias.length);
    const mes = mesTipico(meses);
    return {
      dias: dias.length,
      desde: dias[0]?.fecha ?? null,
      hasta: dias[dias.length - 1]?.fecha ?? null,
      anios,
      tendencia: tendencia(anios),
      meses: [...meses].map(([anio, valores]) => ({ anio, valores })),
      mes,
      semana: continua && !p.acumulado ? porDiaSemana(dias) : null,
      atipicos: p.acumulado
        ? [...dias].sort((a, b) => b.valor - a.valor).slice(0, 8).map((d) => ({ ...d, veces: 0 }))
        : raros.slice(0, 8),
      totalAtipicos: raros.length,
      lluvia: efectoLluvia(dias, lluvia),
      excedencias: p.limite ? excedencias(dias, p.limite.valor) : null,
      calendario: particulas && final ? dias.filter((d) => d.fecha > sumarDias(final, -365)) : [],
      desviaciones: continua ? desviaciones(porMesYAnio(todos, p)) : [],
      proporcion: particulas ? (parametro === "PM25" ? proporcionFina(dias, pareja) : proporcionFina(pareja, dias)) : [],
      categorias:
        parametro === "ICA"
          ? [...porAnio].map(([anio, xs]) => ({ anio, cuentas: CATEGORIAS_AGUA.map((_, i) => xs.filter((x) => categoriaAgua(x) === i).length) })).slice(-8)
          : [],
    };
  },
  ["red-monitoreo-minar-2"],
  opciones,
);

export type DiaEstacion = { estacionId: string; fecha: string; valor: number };

export const tableroAire = unstable_cache(
  async (parametro: "PM25" | "PM10", desde: string, hasta: string): Promise<{ dias: DiaEstacion[]; ultimos: DiaEstacion[] }> => {
    const [dias, ultimos] = await Promise.all([
      db.$queryRaw<DiaEstacion[]>`
        SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
        WHERE "parametro" = ${parametro} AND "estacionId" LIKE 'AIRE:%' AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND "horas" >= ${HORAS_MINIMAS}
        ORDER BY "fecha"`,
      db.$queryRaw<DiaEstacion[]>`
        SELECT DISTINCT ON ("estacionId") "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
        WHERE "parametro" = ${parametro} AND "estacionId" LIKE 'AIRE:%' AND "horas" >= ${HORAS_MINIMAS}
        ORDER BY "estacionId", "fecha" DESC`,
    ]);
    const reciente = ultimos.reduce((m, u) => (u.fecha > m ? u.fecha : m), "");
    return { dias, ultimos: reciente ? ultimos.filter((u) => u.fecha >= sumarDias(reciente, -30)) : [] };
  },
  ["red-monitoreo-tablero-aire"],
  opciones,
);

export const tableroAgua = unstable_cache(
  async (): Promise<{ ultimos: DiaEstacion[]; anios: { anio: number; valor: number }[] }> => {
    const [ultimos, filas] = await Promise.all([
      db.$queryRaw<DiaEstacion[]>`
        SELECT DISTINCT ON ("estacionId") "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
        WHERE "parametro" = 'ICA' AND "estacionId" LIKE 'MDC:%' ORDER BY "estacionId", "fecha" DESC`,
      filasAnuales("MDC", "ICA"),
    ]);
    const reciente = ultimos.reduce((m, u) => (u.fecha > m ? u.fecha : m), "");
    return {
      ultimos: reciente ? ultimos.filter((u) => u.fecha >= sumarDias(reciente, -730)).sort((a, b) => a.valor - b.valor) : [],
      anios: filas.map((f) => ({ anio: f.anio, valor: f.mediana })),
    };
  },
  ["red-monitoreo-tablero-agua"],
  opciones,
);

export const tableroLluvia = unstable_cache(
  async () => {
    const p = parametroDe("RHC", "PRECIPITACION")!;
    const [filas, meses] = await Promise.all([
      filasAnuales("RHC", "PRECIPITACION"),
      db.$queryRaw<{ mes: number; diario: number }[]>`
        SELECT mes, avg(diario)::float8 AS diario FROM (
          SELECT "estacionId", extract(month FROM "fecha")::int AS mes, avg("valor") AS diario
          FROM "MonitoreoDato" WHERE "parametro" = 'PRECIPITACION' AND "estacionId" LIKE 'RHC:%'
          GROUP BY 1, 2 HAVING count(*) >= 60
        ) t GROUP BY mes ORDER BY mes`,
    ]);
    const porEstacion = [...anuales(filas, p, true)]
      .filter(([, xs]) => xs.length >= 3)
      .map(([estacionId, xs]) => ({ estacionId, valor: xs.reduce((s, a) => s + a.valor, 0) / xs.length, anios: xs.length }))
      .sort((a, b) => b.valor - a.valor);
    const DIAS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return { porEstacion, meses: meses.length === 12 ? meses.map((m, i) => m.diario * DIAS[i]) : null };
  },
  ["red-monitoreo-tablero-lluvia"],
  opciones,
);
