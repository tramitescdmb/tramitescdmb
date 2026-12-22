import { db } from "@/lib/db";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, diasEntre, FRACCION_MES, HORAS_MINIMAS, parametroDe, sumarDias, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import {
  agruparNiveles,
  atipicos,
  categoriaAgua,
  CATEGORIAS_AGUA,
  desviaciones,
  efectoLluvia,
  excedencias,
  friedman,
  kruskalWallis,
  lluviaReciente,
  mediana,
  media,
  mesTipico,
  MESES,
  porDiaSemana,
  porMesYAnio,
  proporcionFina,
  resumirAnio,
  semanasCompletas,
  tendencia,
  type Anual,
  type Dia,
  type LluviaMes,
  type Tendencia,
} from "@/lib/red-monitoreo-estadistica";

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

async function filasAnuales(red: Red, parametro: string, { desde, hasta }: Rango, ids: string[]): Promise<FilaAnual[]> {
  return db.$queryRaw<FilaAnual[]>`
    SELECT "estacionId", extract(year FROM "fecha")::int AS anio, avg("valor")::float8 AS promedio,
      (percentile_cont(0.5) WITHIN GROUP (ORDER BY "valor"))::float8 AS mediana, count(*)::int AS n
    FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" LIKE ${`${red}:%`} AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2 ORDER BY 1, 2`;
}

export type Comparada = { estacionId: string; ultimo: Anual; anios: number; tendencia: Tendencia | null; grupo: number | null };

export async function compararEstaciones(red: Red, parametro: string, rango: Rango, ids: string[]): Promise<Comparada[]> {
  const p = parametroDe(red, parametro)!;
  const porEstacion = anuales(await filasAnuales(red, parametro, rango, ids), p, esContinua(red, parametro));
  const todas = [...porEstacion].map(([estacionId, xs]) => ({ estacionId, ultimo: xs[xs.length - 1], anios: xs.length, tendencia: tendencia(xs) }));
  const reciente = Math.max(...todas.map((e) => e.ultimo.anio));
  const vigentes = todas.filter((e) => e.ultimo.anio >= reciente - 5).sort((a, b) => b.ultimo.valor - a.ultimo.valor);
  const grupos = agruparNiveles(vigentes.map((e) => e.ultimo.valor));
  return vigentes.map((e, i) => ({ ...e, grupo: grupos?.[i] ?? null }));
}

export async function minarEstacion(red: Red, estacionId: string, parametro: string, { desde, hasta }: Rango) {
  const p = parametroDe(red, parametro)!;
  const continua = esContinua(red, parametro);
  const particulas = red === "AIRE" && (parametro === "PM25" || parametro === "PM10");
  const [serie, lluvia, pareja] = await Promise.all([
    diasEstacion(estacionId, parametro),
    particulas ? diasEstacion(estacionId, "PRECIP") : [],
    particulas ? diasEstacion(estacionId, parametro === "PM25" ? "PM10" : "PM25") : [],
  ]);
  const hastaElCorte = serie.filter((d) => d.fecha <= hasta);
  const dias = hastaElCorte.filter((d) => d.fecha >= desde);
  const final = dias[dias.length - 1]?.fecha;
  const porAnio = new Map<number, number[]>();
  for (const d of dias) {
    const a = Number(d.fecha.slice(0, 4));
    const g = porAnio.get(a);
    if (g) g.push(d.valor);
    else porAnio.set(a, [d.valor]);
  }
  const filas = [...porAnio].map(([anio, xs]) => ({ estacionId, anio, promedio: media(xs), mediana: mediana(xs), n: xs.length }));
  const anios = anuales(filas, p, continua).get(estacionId) ?? [];
  const meses = continua ? porMesYAnio(dias, p) : new Map<number, (number | null)[]>();
  const raros = p.acumulado ? [] : atipicos(dias, dias.length);
  const mes = mesTipico(meses);
  const semana = continua && !p.acumulado ? porDiaSemana(dias) : null;
  return {
    dias: dias.length,
    desde: dias[0]?.fecha ?? null,
    hasta: final ?? null,
    anios,
    tendencia: tendencia(anios),
    meses: [...meses].map(([anio, valores]) => ({ anio, valores })),
    mes,
    pMes: mes && kruskalWallis(MESES.map((_, i) => [...meses.values()].flatMap((f) => f[i] ?? []))),
    semana,
    pSemana: semana && friedman(semanasCompletas(dias)),
    atipicos: p.acumulado
      ? [...dias].sort((a, b) => b.valor - a.valor).slice(0, 8).map((d) => ({ ...d, veces: 0 }))
      : raros.slice(0, 8),
    totalAtipicos: raros.length,
    lluvia: efectoLluvia(dias, lluvia),
    excedencias: p.limite ? excedencias(dias, p.limite.valor) : null,
    calendario: particulas && final ? dias.filter((d) => d.fecha > sumarDias(final, -365)) : [],
    desviaciones: continua ? desviaciones(porMesYAnio(hastaElCorte, p)).filter((d) => `${d.anio}-${String(d.mes + 1).padStart(2, "0")}` >= desde.slice(0, 7)) : [],
    proporcion: particulas ? (parametro === "PM25" ? proporcionFina(dias, pareja) : proporcionFina(pareja, dias)) : [],
    categorias: parametro === "ICA7" ? [...porAnio].map(([anio, xs]) => ({ anio, cuentas: contarAgua(xs) })) : [],
  };
}

const contarAgua = (xs: number[]) => CATEGORIAS_AGUA.map((_, i) => xs.filter((x) => categoriaAgua(x) === i).length);

export type DiaEstacion = { estacionId: string; fecha: string; valor: number };

/** Días que hay que tener medidos para promediar un periodo: el 75 % y, si pasa de un año, el 75 % de un año. */
const diasMinimos = (r: Rango) => Math.min(diasEntre(r.desde, r.hasta), 365) * FRACCION_MES;

export async function tableroAire(parametro: string, ids: string[], rango: Rango) {
  const dias = await db.$queryRaw<DiaEstacion[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND "horas" >= ${HORAS_MINIMAS}
    ORDER BY "fecha"`;
  const limite = parametroDe("AIRE", parametro)!.limite!.valor;
  const contar = (clave: (d: DiaEstacion) => string) => {
    const grupos = new Map<string, { cuentas: number[]; valores: number[]; ultimo: DiaEstacion; maximo: DiaEstacion }>();
    for (const d of dias) {
      const g = grupos.get(clave(d)) ?? { cuentas: CATEGORIAS_ICA.map(() => 0), valores: [], ultimo: d, maximo: d };
      g.cuentas[CATEGORIAS_ICA.indexOf(categoriaIca(calcularIca(parametro, d.valor)!))]++;
      g.valores.push(d.valor);
      g.ultimo = d;
      if (d.valor > g.maximo.valor) g.maximo = d;
      grupos.set(clave(d), g);
    }
    return [...grupos].map(([k, g]) => ({ clave: k, cuentas: g.cuentas, n: g.valores.length, promedio: media(g.valores), sobre: g.valores.filter((v) => v > limite).length, maximo: g.maximo, completa: g.valores.length >= diasMinimos(rango), ultimo: g.ultimo }));
  };
  return {
    dias: dias.length,
    buenos: dias.filter((d) => calcularIca(parametro, d.valor)! <= CATEGORIAS_ICA[0].max).length,
    sobre: dias.filter((d) => d.valor > limite).length,
    estaciones: contar((d) => d.estacionId),
    anios: contar((d) => d.fecha.slice(0, 4)),
  };
}

export const GASES = ["O3", "NO2", "SO2", "CO"] as const;
export type ResumenGas = { estacionId: string; parametro: string; promedio: number; maximo: number; dias: number };

/** Promedios diarios de los gases en el periodo, solo con días de 18 horas o más. */
export async function resumenGases(ids: string[], rango: Rango): Promise<ResumenGas[]> {
  return db.$queryRaw<ResumenGas[]>`
    SELECT "estacionId", "parametro", avg("valor") AS promedio, max("valor") AS maximo, count(*)::int AS dias FROM "MonitoreoDato"
    WHERE "parametro" = ANY(${[...GASES]}::text[]) AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND "horas" >= ${HORAS_MINIMAS}
    GROUP BY 1, 2`;
}

type Muestra = { fecha: string; valor: number };
export type PuntoAgua = { estacionId: string; valor: number; muestras: number; ultima: string; valorUltimo: number; anterior: Muestra | null };
/** Último mes con muestreo: mediana de todas sus muestras. */
export type MesAgua = { anio: number; mes: number; valor: number; puntos: number };

export async function tableroAgua(ids: string[], rango: Rango) {
  const muestras = await db.$queryRaw<DiaEstacion[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
    WHERE "parametro" = 'ICA7' AND "estacionId" LIKE 'MDC:%' AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date
    ORDER BY "fecha"`;
  const agrupar = (xs: DiaEstacion[]) => {
    const grupos = new Map<string, DiaEstacion[]>();
    for (const m of xs) grupos.set(m.estacionId, [...(grupos.get(m.estacionId) ?? []), m]);
    return [...grupos].map(([estacionId, ms]): PuntoAgua => ({ estacionId, valor: mediana(ms.map((m) => m.valor)), muestras: ms.length, ultima: ms[ms.length - 1].fecha, valorUltimo: ms[ms.length - 1].valor, anterior: ms[ms.length - 2] ?? null }));
  };
  const anios = [...new Set(muestras.map((m) => m.fecha.slice(0, 4)))];
  const mes = muestras.at(-1)?.fecha.slice(0, 7);
  const delMes = muestras.filter((m) => m.fecha.slice(0, 7) === mes);
  const ultimoMes: MesAgua | null = mes ? { anio: Number(mes.slice(0, 4)), mes: Number(mes.slice(5)) - 1, valor: mediana(delMes.map((m) => m.valor)), puntos: new Set(delMes.map((m) => m.estacionId)).size } : null;
  return {
    muestras: muestras.length,
    ultimoMes,
    puntos: agrupar(muestras).sort((a, b) => a.valor - b.valor),
    anios: anios.map((anio) => ({ anio, cuentas: contarAgua(agrupar(muestras.filter((m) => m.fecha.startsWith(anio))).map((p) => p.valor)) })),
  };
}

const DIAS_MES = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export async function tableroLluvia(ids: string[], rango: Rango) {
  const p = parametroDe("RHC", "PRECIPITACION")!;
  const minimo = Math.min(60, 21 * Math.ceil(diasEntre(rango.desde, rango.hasta) / 366));
  const [filas, meses, totales, mensuales, ultimas] = await Promise.all([
    filasAnuales("RHC", "PRECIPITACION", rango, ids),
    db.$queryRaw<{ mes: number; diario: number }[]>`
      SELECT mes, avg(diario)::float8 AS diario FROM (
        SELECT "estacionId", extract(month FROM "fecha")::int AS mes, avg("valor") AS diario
        FROM "MonitoreoDato" WHERE "parametro" = 'PRECIPITACION' AND "estacionId" LIKE 'RHC:%' AND "estacionId" = ANY(${ids}::text[])
          AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
        GROUP BY 1, 2 HAVING count(*) >= ${minimo}
      ) t GROUP BY mes ORDER BY mes`,
    db.$queryRaw<{ estacionId: string; total: number; dias: number }[]>`
      SELECT "estacionId", sum("valor")::float8 AS total, count(*)::int AS dias FROM "MonitoreoDato"
      WHERE "parametro" = 'PRECIPITACION' AND "estacionId" LIKE 'RHC:%' AND "estacionId" = ANY(${ids}::text[])
        AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1`,
    // Desde el inicio de la serie, no del periodo: es el promedio histórico con el que se comparan los últimos meses.
    db.$queryRaw<LluviaMes[]>`
      SELECT "estacionId", to_char(mes, 'YYYY-MM') AS mes, (diario * extract(day FROM mes + interval '1 month' - interval '1 day'))::float8 AS valor FROM (
        SELECT "estacionId", date_trunc('month', "fecha"::timestamp) AS mes, avg("valor") AS diario, count(*) AS dias
        FROM "MonitoreoDato" WHERE "parametro" = 'PRECIPITACION' AND "estacionId" LIKE 'RHC:%' AND "estacionId" = ANY(${ids}::text[])
          AND "fecha" <= ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
        GROUP BY 1, 2
      ) t WHERE dias >= ${FRACCION_MES}::float8 * extract(day FROM mes + interval '1 month' - interval '1 day')`,
    db.$queryRaw<{ estacionId: string; fecha: string }[]>`
      SELECT "estacionId", to_char(max("fecha"), 'YYYY-MM-DD') AS fecha FROM "MonitoreoDato"
      WHERE "parametro" = 'PRECIPITACION' AND "estacionId" = ANY(${ids}::text[]) AND "fecha" <= ${rango.hasta}::date GROUP BY 1`,
  ]);
  const completos = anuales(filas, p, true);
  const aniosMinimos = Math.min(3, Math.max(0, ...[...completos.values()].map((xs) => xs.length)));
  const porAnio = new Map<number, number[]>();
  for (const xs of completos.values()) for (const a of xs) porAnio.set(a.anio, [...(porAnio.get(a.anio) ?? []), a.valor]);
  const porMes = MESES.map((_, i) => {
    const m = meses.find((x) => x.mes === i + 1);
    return m ? m.diario * DIAS_MES[i] : null;
  });
  return {
    estaciones: totales.length,
    aniosMinimos,
    diasMinimosMes: minimo,
    porEstacion: [...completos]
      .filter(([, xs]) => xs.length >= aniosMinimos)
      .map(([estacionId, xs]) => ({ estacionId, valor: media(xs.map((a) => a.valor)) }))
      .sort((a, b) => b.valor - a.valor),
    totales: totales
      .filter((t) => t.dias >= diasMinimos(rango))
      .map((t) => ({ estacionId: t.estacionId, valor: t.total }))
      .sort((a, b) => b.valor - a.valor),
    anios: [...porAnio].sort((a, b) => a[0] - b[0]).map(([anio, xs]) => ({ anio, valor: media(xs), estaciones: xs.length })),
    meses: porMes.some((v) => v !== null) ? porMes : null,
    reciente: lluviaReciente(mensuales, rango.desde),
    ultimaFecha: new Map(ultimas.map((u) => [u.estacionId, u.fecha])),
  };
}
