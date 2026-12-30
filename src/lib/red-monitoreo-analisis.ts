import { db } from "@/lib/db";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, diasEntre, FRACCION_MES, HORAS_MINIMAS, parametroDe, sumarDias, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import { aportesIca7, asociaciones, efectoEnso, gumbel, type AportesIca7, type Asociacion, type EfectoEnso, type Pareado, type Retorno } from "@/lib/red-monitoreo-asociacion";
import type { VariablesIca7 } from "@/lib/red-monitoreo-ica7";
import { oniVigente, type Enso } from "@/lib/red-monitoreo-oni";
import {
  agruparNiveles,
  categoriaAgua,
  CATEGORIAS_AGUA,
  desviaciones,
  desviacionesConjuntas,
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
  promediarMeses,
  proporcionFina,
  puntajesZ,
  resumirAnio,
  semanasCompletas,
  tablaDeMeses,
  tendencia,
  tendenciaRegional,
  Z_ATIPICO,
  type Anual,
  type Desviacion,
  type Dia,
  type EfectoLluvia,
  type Excedencias,
  type LluviaMes,
  type MesesPorAnio,
  type Proporcion,
  type Prueba,
  type Tendencia,
} from "@/lib/red-monitoreo-estadistica";

/** Las concentraciones se comparan por su logaritmo y, en el aire, con las del mismo mes calendario. */
export const escalaAtipicos = (p: Parametro) => ({ logaritmo: p.mejor === "menos", porMes: p.red === "AIRE" && p.mejor === "menos" });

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

/** Valor anual de cada estación, solo con los años que tienen datos suficientes. */
export type AniosPorEstacion = Map<string, Anual[]>;

export async function aniosPorEstacion(red: Red, parametro: string, rango: Rango, ids: string[]): Promise<AniosPorEstacion> {
  return anuales(await filasAnuales(red, parametro, rango, ids), parametroDe(red, parametro)!, esContinua(red, parametro));
}

export type Comparada = { estacionId: string; ultimo: Anual; anios: number; tendencia: Tendencia | null; grupo: number | null };

export function compararEstaciones(porEstacion: AniosPorEstacion): Comparada[] {
  const todas = [...porEstacion].map(([estacionId, xs]) => ({ estacionId, ultimo: xs[xs.length - 1], anios: xs.length, tendencia: tendencia(xs) }));
  const reciente = Math.max(...todas.map((e) => e.ultimo.anio));
  const vigentes = todas.filter((e) => e.ultimo.anio >= reciente - 5).sort((a, b) => b.ultimo.valor - a.ultimo.valor);
  const grupos = agruparNiveles(vigentes.map((e) => e.ultimo.valor));
  return vigentes.map((e, i) => ({ ...e, grupo: grupos?.[i] ?? null }));
}

type DiaDe = Dia & { estacionId: string };
/** `z`, `mediana` y `mad` no existen en los máximos de lluvia, que solo se ordenan. */
export type Registro = DiaDe & { veces: number; z: number; mediana: number; mad: number };

/** Lo que solo existe cuando se analizan todas las estaciones a la vez. */
export type Conjunto = {
  /** Estaciones con datos en el periodo. */
  estaciones: number;
  /** Cuántas estaciones entran en el valor de cada año. */
  porAnio: Map<number, number>;
  /** Último año: estaciones sobre el límite anual y estaciones con el año completo. */
  sobreAnual: { anio: number; sobre: number; total: number } | null;
  /** Estaciones donde la concentración baja, sube o no cambia de forma significativa con la lluvia. `ejemplo` es la de mayor diferencia. */
  lluvia: { baja: number; sube: number; igual: number; ejemplo: string } | null;
  /** La estación con más días sobre el límite diario. */
  masExcedencias: { estacionId: string; dias: number; validos: number } | null;
};

export type MuestraIca7 = { fecha: string; estacionId: string; valor: number; variables: VariablesIca7 };

export type Mineria = {
  /** Días o muestras analizados. Con todas las estaciones, cada día se cuenta por estación. */
  dias: number;
  desde: string | null;
  hasta: string | null;
  anios: Anual[];
  tendencia: Tendencia | null;
  meses: { anio: number; valores: (number | null)[] }[];
  mes: number[] | null;
  pMes: Prueba | null;
  semana: number[] | null;
  pSemana: Prueba | null;
  atipicos: Registro[];
  totalAtipicos: number;
  /** El registro más alejado de la mediana, sea o no atípico. */
  masLejano: Registro | null;
  lluvia: EfectoLluvia | null;
  excedencias: Excedencias | null;
  calendario: Dia[];
  desviaciones: Desviacion[];
  proporcion: Proporcion[];
  categorias: { anio: number; cuentas: number[] }[];
  ultimaMuestra: MuestraIca7 | null;
  /** Qué le resta cada variable al ICA7. */
  aportes: AportesIca7 | null;
  /** Lo mismo año por año: muestra qué variable explica un cambio en la calidad. */
  aportesAnio: (AportesIca7 & { anio: number })[];
  asociaciones: Asociacion[];
  enso: Enso;
  efectoEnso: EfectoEnso | null;
  /** Periodo de retorno de la lluvia máxima diaria, solo para una estación. */
  retorno: Retorno | null;
  /** Días con valores atípicos y, entre ellos, los que tuvieron dos estaciones o más a la vez, en total y por mes del año. */
  diasAtipicos: { total: number; simultaneos: number; porMes: { una: number; varias: number }[] };
  conjunto: Conjunto | null;
};

const MAX_REGISTROS = 8;
const aportesPorAnio = (muestras: MuestraIca7[]): Mineria["aportesAnio"] =>
  [...new Set(muestras.map((x) => x.fecha.slice(0, 4)))].sort().map((anio) => ({ anio: Number(anio), ...aportesIca7(muestras.filter((x) => x.fecha.startsWith(anio)).map((x) => x.variables))! }));
const VARIABLES_ICA7: Record<string, keyof VariablesIca7> = {
  SATURACION: "saturacion",
  SOLIDOSSUSPENDIDOS: "sst",
  DQO: "dqo",
  CONDUCTIVIDAD: "conductividad",
  NITROGENOTOTAL: "nitrogeno",
  FOSFOROTOTAL: "fosforo",
  PH: "ph",
  COLIFORMESFECALES: "coliformes",
};

/** Las variables de cada muestra con ICA7, de la más antigua a la más reciente. */
async function muestrasIca7(ids: string[], { desde, hasta }: Rango): Promise<MuestraIca7[]> {
  const filas = await db.$queryRaw<{ estacionId: string; fecha: string; datos: Record<string, number> }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, json_object_agg("parametro", "valor") AS datos FROM "MonitoreoDato"
    WHERE "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND "parametro" = ANY(${["ICA7", ...Object.keys(VARIABLES_ICA7)]}::text[])
    GROUP BY 1, "fecha" ORDER BY "fecha", 1`;
  return filas
    .filter((f) => "ICA7" in f.datos && Object.keys(VARIABLES_ICA7).every((k) => k in f.datos))
    .map((f) => ({ fecha: f.fecha, estacionId: f.estacionId, valor: f.datos.ICA7, variables: Object.fromEntries(Object.entries(VARIABLES_ICA7).map(([k, v]) => [v, f.datos[k]])) as VariablesIca7 }));
}

const ASOCIABLES: Record<Red, string[]> = {
  AIRE: ["PM25", "PM10", "O3", "NO2", "SO2", "CO", "TEMP", "HUMR", "PRECIP"],
  MDC: ["OD", "SATURACION", "DBO5", "DQO", "PH", "CONDUCTIVIDAD", "TEMPERATURAAGUA", "TURBIEDAD", "SOLIDOSSUSPENDIDOS", "COLIFORMESFECALES", "COLIFORMESTOTALES", "DUREZA", "ALCALINIDAD", "NITRATOS", "NITROGENOTOTAL", "FOSFOROTOTAL"],
  RHC: ["PRECIPITACION", "TEMPERATURA", "HUMEDAD", "CAUDAL", "NIVEL"],
};
/** Un parámetro que se calcula con el otro no dice nada nuevo. */
const DERIVADOS = [["OD", "SATURACION"], ["NITRATOS", "NITROGENOTOTAL"]];

async function asociacionesDe(red: Red, parametro: string, ids: string[], { desde, hasta }: Rango): Promise<Asociacion[]> {
  const propio = sustancia(parametro);
  const otros = ASOCIABLES[red].filter((o) => o !== propio && !DERIVADOS.some((d) => d.includes(propio) && d.includes(o)));
  const pares = await db.$queryRaw<Pareado[]>`
    SELECT a."estacionId", b."parametro", array_agg(to_char(a."fecha", 'YYYY-MM-DD') ORDER BY a."fecha") AS fechas,
      array_agg(a."valor"::float8 ORDER BY a."fecha") AS x, array_agg(b."valor"::float8 ORDER BY a."fecha") AS y
    FROM "MonitoreoDato" a JOIN "MonitoreoDato" b ON b."estacionId" = a."estacionId" AND b."fecha" = a."fecha" AND b."parametro" = ANY(${otros}::text[])
    WHERE a."parametro" = ${parametro} AND a."estacionId" = ANY(${ids}::text[]) AND a."fecha" BETWEEN ${desde}::date AND ${hasta}::date
      AND (a."horas" IS NULL OR a."horas" >= ${HORAS_MINIMAS}) AND (b."horas" IS NULL OR b."horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2`;
  return asociaciones(pares, esContinua(red, parametro));
}

function simultaneos(raros: DiaDe[]) {
  const cuentas = new Map<string, number>();
  for (const d of raros) cuentas.set(d.fecha, (cuentas.get(d.fecha) ?? 0) + 1);
  const porMes = MESES.map((_, mes) => {
    const ns = [...cuentas].filter(([f]) => Number(f.slice(5, 7)) === mes + 1).map(([, n]) => n);
    return { una: ns.filter((n) => n === 1).length, varias: ns.filter((n) => n > 1).length };
  });
  return { total: cuentas.size, simultaneos: porMes.reduce((s, m) => s + m.varias, 0), porMes };
}

/** El día más lluvioso de cada año completo. */
const maximosAnuales = (dias: Dia[], anios: Anual[]) => {
  const grupos = agruparAnios(dias);
  return anios.map((a) => Math.max(...grupos.get(a.anio)!));
};

function agruparAnios(dias: Dia[]): Map<number, number[]> {
  const grupos = new Map<number, number[]>();
  for (const d of dias) {
    const anio = Number(d.fecha.slice(0, 4));
    const g = grupos.get(anio);
    if (g) g.push(d.valor);
    else grupos.set(anio, [d.valor]);
  }
  return grupos;
}

const categoriasPorAnio = (dias: Dia[]): Mineria["categorias"] => [...agruparAnios(dias)].map(([anio, xs]) => ({ anio, cuentas: contarAgua(xs) }));

const enFilas = (meses: MesesPorAnio) => [...meses].map(([anio, valores]) => ({ anio, valores }));
const pruebaMeses = (meses: MesesPorAnio) => kruskalWallis(MESES.map((_, i) => [...meses.values()].flatMap((f) => f[i] ?? [])));
const mesDe = (d: { anio: number; mes: number }) => `${d.anio}-${String(d.mes + 1).padStart(2, "0")}`;
const esParticula = (red: Red, parametro: string) => red === "AIRE" && (parametro === "PM25" || parametro === "PM10");
/** «PM10» para «PM10» y «O3» para «O38H»: los máximos de 1 y 8 horas son de la misma sustancia. */
export const sustancia = (parametro: string) => parametro.replace(/[18]H$/, "");
const parejaDe = (parametro: string) => (parametro === "PM25" ? "PM10" : "PM25");

export async function minarEstacion(red: Red, estacionId: string, parametro: string, { desde, hasta }: Rango, porEstacion: AniosPorEstacion): Promise<Mineria> {
  const p = parametroDe(red, parametro)!;
  const continua = esContinua(red, parametro);
  const particulas = esParticula(red, parametro);
  const [serie, lluvia, pareja, muestras, asociadas, enso] = await Promise.all([
    diasEstacion(estacionId, parametro),
    particulas ? diasEstacion(estacionId, "PRECIP") : [],
    particulas ? diasEstacion(estacionId, parejaDe(parametro)) : [],
    parametro === "ICA7" ? muestrasIca7([estacionId], { desde, hasta }) : [],
    asociacionesDe(red, parametro, [estacionId], { desde, hasta }),
    oniVigente(),
  ]);
  const hastaElCorte = serie.filter((d) => d.fecha <= hasta).map((d) => ({ ...d, estacionId }));
  const dias = hastaElCorte.filter((d) => d.fecha >= desde);
  const final = dias[dias.length - 1]?.fecha;
  const anios = porEstacion.get(estacionId) ?? [];
  const meses: MesesPorAnio = continua ? porMesYAnio(dias, p) : new Map();
  const puntajes = p.acumulado ? [] : puntajesZ(dias, escalaAtipicos(p));
  const raros = puntajes.filter((d) => d.z >= Z_ATIPICO);
  const mes = mesTipico(meses);
  const semana = continua && !p.acumulado ? porDiaSemana(dias) : null;
  return {
    dias: dias.length,
    desde: dias[0]?.fecha ?? null,
    hasta: final ?? null,
    anios,
    tendencia: tendencia(anios),
    meses: enFilas(meses),
    mes,
    pMes: mes && pruebaMeses(meses),
    semana,
    pSemana: semana && friedman(semanasCompletas(dias)),
    atipicos: p.acumulado ? [...dias].sort((a, b) => b.valor - a.valor).slice(0, MAX_REGISTROS).map((d) => ({ ...d, veces: 0, z: 0, mediana: 0, mad: 0 })) : raros.slice(0, MAX_REGISTROS),
    totalAtipicos: raros.length,
    masLejano: puntajes[0] ?? null,
    lluvia: efectoLluvia(dias, lluvia),
    excedencias: p.limite ? excedencias(dias, p.limite.valor) : null,
    calendario: particulas && final ? dias.filter((d) => d.fecha > sumarDias(final, -365)) : [],
    desviaciones: continua ? desviaciones(porMesYAnio(hastaElCorte, p)).filter((d) => mesDe(d) >= desde.slice(0, 7)) : [],
    proporcion: particulas ? (parametro === "PM25" ? proporcionFina(dias, pareja) : proporcionFina(pareja, dias)) : [],
    categorias: parametro === "ICA7" ? categoriasPorAnio(dias) : [],
    ultimaMuestra: muestras[muestras.length - 1] ?? null,
    aportes: aportesIca7(muestras.map((x) => x.variables)),
    aportesAnio: aportesPorAnio(muestras),
    asociaciones: asociadas,
    enso,
    efectoEnso: efectoEnso([meses], enso),
    retorno: p.acumulado ? gumbel(maximosAnuales(dias, anios)) : null,
    diasAtipicos: simultaneos(raros),
    conjunto: null,
  };
}

const agrupar = <T extends { estacionId: string }>(filas: T[]) => {
  const grupos = new Map<string, T[]>();
  for (const f of filas) {
    const g = grupos.get(f.estacionId);
    if (g) g.push(f);
    else grupos.set(f.estacionId, [f]);
  }
  return grupos;
};

async function diasDeLaRed(parametro: string, ids: string[], { desde, hasta }: Rango): Promise<DiaDe[]> {
  return db.$queryRaw<DiaDe[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date
      AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    ORDER BY "fecha"`;
}

/** Los meses de cada estación desde el comienzo de su serie: los anteriores al periodo son la historia de las desviaciones. */
async function mesesDeLaRed(p: Parametro, ids: string[], hasta: string): Promise<MesesPorAnio[]> {
  const filas = await db.$queryRaw<{ estacionId: string; mes: string; promedio: number; n: number }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM') AS mes, avg("valor")::float8 AS promedio, count(*)::int AS n FROM "MonitoreoDato"
    WHERE "parametro" = ${p.codigo} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" <= ${hasta}::date
      AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2`;
  return [...agrupar(filas).values()].map((xs) => tablaDeMeses(xs, p));
}

/** La lluvia diaria son cientos de miles de filas: se leen solo el conteo y los días mayores. */
async function maximosDeLaRed(parametro: string, ids: string[], { desde, hasta }: Rango) {
  const [[total], mayores] = await Promise.all([
    db.$queryRaw<{ dias: number; estaciones: number; desde: string | null; hasta: string | null }[]>`
      SELECT count(*)::int AS dias, count(DISTINCT "estacionId")::int AS estaciones, to_char(min("fecha"), 'YYYY-MM-DD') AS desde, to_char(max("fecha"), 'YYYY-MM-DD') AS hasta
      FROM "MonitoreoDato" WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})`,
    db.$queryRaw<DiaDe[]>`
      SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
      WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      ORDER BY "valor" DESC, "fecha" DESC LIMIT ${MAX_REGISTROS}`,
  ]);
  return { ...total, mayores };
}

/** Un valor por fecha a partir de los de todas las estaciones. */
function porFecha(dias: DiaDe[], resumir: (xs: number[]) => number): Dia[] {
  const grupos = new Map<string, number[]>();
  for (const d of dias) {
    const g = grupos.get(d.fecha);
    if (g) g.push(d.valor);
    else grupos.set(d.fecha, [d.valor]);
  }
  return [...grupos].map(([fecha, xs]) => ({ fecha, valor: resumir(xs) }));
}

/**
 * El mismo análisis para todas las estaciones. Las estaciones cambian de un año a otro, así que cada comparación se hace
 * dentro de la misma estación (tendencia, desviaciones, atípicos y lluvia) y después se reúnen los resultados.
 */
export async function minarRed(red: Red, parametro: string, rango: Rango, porEstacion: AniosPorEstacion, ids: string[]): Promise<Mineria> {
  const p = parametroDe(red, parametro)!;
  const continua = esContinua(red, parametro);
  const particulas = esParticula(red, parametro);
  const [dias, maximos, tablas, lluvias, parejas, muestras, asociadas, enso] = await Promise.all([
    p.acumulado ? [] : diasDeLaRed(parametro, ids, rango),
    p.acumulado ? maximosDeLaRed(parametro, ids, rango) : null,
    continua ? mesesDeLaRed(p, ids, rango.hasta) : [],
    particulas ? diasDeLaRed("PRECIP", ids, rango).then(agrupar) : new Map<string, DiaDe[]>(),
    particulas ? diasDeLaRed(parejaDe(parametro), ids, rango) : [],
    parametro === "ICA7" ? muestrasIca7(ids, rango) : [],
    asociacionesDe(red, parametro, ids, rango),
    oniVigente(),
  ]);
  const series = agrupar(dias);
  const final = dias[dias.length - 1]?.fecha;

  const valoresAnuales = new Map<number, number[]>();
  for (const a of [...porEstacion.values()].flat()) valoresAnuales.set(a.anio, [...(valoresAnuales.get(a.anio) ?? []), a.valor]);
  const muestrasPorAnio = continua ? null : agruparAnios(dias);
  const anios = [...valoresAnuales]
    .sort((a, b) => a[0] - b[0])
    .map(([anio, xs]) => ({ anio, valor: muestrasPorAnio ? mediana(muestrasPorAnio.get(anio)!) : media(xs), n: xs.length }));

  // Un mes cortado por el comienzo del periodo entra si conserva el 75 % de sus días.
  const enPeriodo = (mes: string) => `${mes}-08` >= rango.desde;
  const tablasDelPeriodo = tablas.map((t) => new Map([...t].map(([anio, valores]) => [anio, valores.map((v, mes) => (enPeriodo(mesDe({ anio, mes })) ? v : null))] as const).filter(([, valores]) => valores.some((v) => v !== null))));
  const meses = promediarMeses(tablasDelPeriodo);
  const mes = mesTipico(meses);
  const promedioDiario = continua && !p.acumulado ? porFecha(dias, media) : [];
  const semana = continua && !p.acumulado ? porDiaSemana(promedioDiario) : null;

  const puntajes = [...series.values()].flatMap((xs) => puntajesZ(xs, escalaAtipicos(p))).sort((a, b) => b.z - a.z);
  const raros = puntajes.filter((d) => d.z >= Z_ATIPICO);
  const efectos = [...series].flatMap(([estacionId, xs]) => {
    const e = efectoLluvia(xs, lluvias.get(estacionId) ?? []);
    return e ? [{ ...e, estacionId }] : [];
  });
  const mayorEfecto = efectos.reduce((x, e) => (Math.abs(e.z) > Math.abs(x.z) ? e : x), efectos[0]);
  const claro = (e: EfectoLluvia) => e.p < 0.05 && Math.abs(e.conLluvia / e.sinLluvia - 1) >= 0.05;
  const conClave = (xs: DiaDe[]) => xs.map((d) => ({ fecha: `${d.fecha}|${d.estacionId}`, valor: d.valor }));
  const maximoDiario = p.limite || particulas ? porFecha(dias, (xs) => Math.max(...xs)) : [];
  const excesos = p.limite ? [...series].map(([estacionId, xs]) => ({ estacionId, dias: xs.filter((d) => d.valor > p.limite!.valor).length, validos: xs.length })) : [];
  const ultimoAnio = anios[anios.length - 1]?.anio;
  const delUltimo = [...porEstacion.values()].flatMap((xs) => xs.filter((a) => a.anio === ultimoAnio));

  return {
    dias: maximos?.dias ?? dias.length,
    desde: maximos ? maximos.desde : (dias[0]?.fecha ?? null),
    hasta: maximos ? maximos.hasta : (final ?? null),
    anios,
    tendencia: tendenciaRegional([...porEstacion.values()]),
    meses: enFilas(meses),
    mes,
    pMes: mes && pruebaMeses(meses),
    semana,
    pSemana: semana && friedman(semanasCompletas(promedioDiario)),
    atipicos: maximos ? maximos.mayores.map((d) => ({ ...d, veces: 0, z: 0, mediana: 0, mad: 0 })) : raros.slice(0, MAX_REGISTROS),
    totalAtipicos: raros.length,
    masLejano: puntajes[0] ?? null,
    lluvia: mayorEfecto
      ? {
          ...mayorEfecto,
          conLluvia: media(efectos.map((e) => e.conLluvia)),
          sinLluvia: media(efectos.map((e) => e.sinLluvia)),
          diasCon: efectos.reduce((s, e) => s + e.diasCon, 0),
          diasSin: efectos.reduce((s, e) => s + e.diasSin, 0),
          desde: efectos.reduce((x, e) => (e.desde < x ? e.desde : x), mayorEfecto.desde),
          hasta: efectos.reduce((x, e) => (e.hasta > x ? e.hasta : x), mayorEfecto.hasta),
        }
      : null,
    excedencias: p.limite ? excedencias(maximoDiario, p.limite.valor) : null,
    calendario: particulas && final ? maximoDiario.filter((d) => d.fecha > sumarDias(final, -365)) : [],
    desviaciones: desviacionesConjuntas(tablas).filter((d) => mesDe(d) >= rango.desde.slice(0, 7)),
    proporcion: particulas ? (parametro === "PM25" ? proporcionFina(conClave(dias), conClave(parejas)) : proporcionFina(conClave(parejas), conClave(dias))) : [],
    categorias: parametro === "ICA7" ? categoriasPorAnio(dias) : [],
    ultimaMuestra: muestras[muestras.length - 1] ?? null,
    aportes: aportesIca7(muestras.map((x) => x.variables)),
    aportesAnio: aportesPorAnio(muestras),
    asociaciones: asociadas,
    enso,
    efectoEnso: efectoEnso(tablasDelPeriodo, enso),
    retorno: null,
    diasAtipicos: simultaneos(raros),
    conjunto: {
      estaciones: maximos?.estaciones ?? series.size,
      porAnio: new Map(anios.map((a) => [a.anio, a.n])),
      sobreAnual: p.limiteAnual === undefined || ultimoAnio === undefined ? null : { anio: ultimoAnio, sobre: delUltimo.filter((a) => a.valor > p.limiteAnual!).length, total: delUltimo.length },
      lluvia: mayorEfecto
        ? {
            baja: efectos.filter((e) => claro(e) && e.conLluvia < e.sinLluvia).length,
            sube: efectos.filter((e) => claro(e) && e.conLluvia > e.sinLluvia).length,
            igual: efectos.filter((e) => !claro(e)).length,
            ejemplo: mayorEfecto.estacionId,
          }
        : null,
      masExcedencias: excesos.length ? excesos.reduce((x, e) => (e.dias > x.dias ? e : x)) : null,
    },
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
    return [...grupos].map(([k, g]) => ({ clave: k, cuentas: g.cuentas, n: g.valores.length, promedio: media(g.valores), mediana: mediana(g.valores), sobre: g.valores.filter((v) => v > limite).length, maximo: g.maximo, completa: g.valores.length >= diasMinimos(rango), ultimo: g.ultimo }));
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
    // Desde el inicio de la serie, no del periodo: es el promedio de los años anteriores con el que se comparan los últimos meses.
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
