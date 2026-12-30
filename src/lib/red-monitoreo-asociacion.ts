import { kruskalWallis, media, mediana, probabilidad, rangos, type MesesPorAnio, type Prueba } from "@/lib/red-monitoreo-estadistica";
import { PESOS_ICA7, subindicesIca7, type VariablesIca7 } from "@/lib/red-monitoreo-ica7";
import { claveMes, type Enso, type FaseEnso } from "@/lib/red-monitoreo-oni";

/** Valores de dos parámetros medidos en la misma estación y la misma fecha. */
export type Pareado = { estacionId: string; parametro: string; fechas: string[]; x: number[]; y: number[] };

/**
 * `rho` es la correlación de Spearman; `efectivos`, los datos independientes a los que equivale la muestra; `quintos`, cuánto
 * se aparta el parámetro de su promedio cuando el otro está en su 20 % más bajo, en el siguiente, y así hasta el 20 % más alto.
 */
export type Asociacion = { parametro: string; rho: number; n: number; efectivos: number; estaciones: number; p: number; clara: boolean; quintos: number[] };

export const RHO_MINIMO = 0.2;
const MINIMO_DIAS = 60;
const MINIMO_MUESTRAS = 8;

export function pearson(a: number[], b: number[]): number {
  const [ma, mb] = [media(a), media(b)];
  let [sab, saa, sbb] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Resta a cada valor el promedio de su mes: así dos parámetros no se asocian solo porque comparten la temporada. */
function sinTemporada(fechas: string[], xs: number[]): number[] {
  const meses = new Map<string, { suma: number; n: number }>();
  fechas.forEach((f, i) => {
    const m = meses.get(f.slice(0, 7)) ?? { suma: 0, n: 0 };
    meses.set(f.slice(0, 7), { suma: m.suma + xs[i], n: m.n + 1 });
  });
  return xs.map((x, i) => {
    const m = meses.get(fechas[i].slice(0, 7))!;
    return x - m.suma / m.n;
  });
}

/** Correlación de cada día con el siguiente. */
function persistencia(fechas: string[], r: number[]): number {
  const [hoy, manana]: number[][] = [[], []];
  for (let i = 1; i < r.length; i++) {
    if (Date.parse(fechas[i]) - Date.parse(fechas[i - 1]) !== 86_400_000) continue;
    hoy.push(r[i - 1]);
    manana.push(r[i]);
  }
  return hoy.length >= 30 ? pearson(hoy, manana) : 0;
}

/** Diferencia de `x` frente a su promedio en cada quinto de los datos, ordenados por el puesto del otro parámetro. */
function porQuintos(puestos: number[], x: number[]): number[] {
  const orden = puestos.map((_, i) => i).sort((i, j) => puestos[i] - puestos[j]);
  const promedio = media(x);
  return [0, 1, 2, 3, 4].map((q) => {
    const grupo = orden.slice(Math.round((q * x.length) / 5), Math.round(((q + 1) * x.length) / 5));
    return promedio === 0 ? 0 : media(grupo.map((i) => x[i])) / promedio - 1;
  });
}

/**
 * Asociación de un parámetro con los demás. La correlación se calcula dentro de cada estación y se reúne con la
 * transformación de Fisher. En las series diarias se descuenta la temporada y la persistencia de un día a otro
 * (Bretherton), y la significancia usa los datos de una estación típica, porque las estaciones cercanas no son independientes.
 */
export function asociaciones(pares: Pareado[], diaria: boolean): Asociacion[] {
  const grupos = new Map<string, { rho: number; n: number; efectivos: number; quintos: number[] }[]>();
  for (const { parametro, fechas, x, y } of pares) {
    if (x.length < (diaria ? MINIMO_DIAS : MINIMO_MUESTRAS)) continue;
    const [a, b] = [x, y].map((v) => rangos(diaria ? sinTemporada(fechas, v) : v).r);
    if (new Set(a).size < 3 || new Set(b).size < 3) continue;
    const k = diaria ? persistencia(fechas, a) * persistencia(fechas, b) : 0;
    const efectivos = Math.min(x.length, Math.max(4, (x.length * (1 - k)) / (1 + k)));
    const g = grupos.get(parametro) ?? [];
    g.push({ rho: pearson(a, b), n: x.length, efectivos, quintos: porQuintos(b, x) });
    grupos.set(parametro, g);
  }
  const fisher = (r: number) => Math.atanh(Math.max(-0.999, Math.min(0.999, r)));
  return [...grupos]
    .map(([parametro, g]) => {
      const peso = g.reduce((s, e) => s + e.efectivos - 3, 0);
      const z = g.reduce((s, e) => s + (e.efectivos - 3) * fisher(e.rho), 0) / peso;
      const libres = diaria ? mediana(g.map((e) => e.efectivos)) - 3 : peso;
      // Bonferroni: con muchos parámetros a la vez, alguno parecería asociado por azar.
      const p = Math.min(1, probabilidad(z * Math.sqrt(libres / 1.06)) * grupos.size);
      const rho = Math.tanh(z);
      return { parametro, rho, n: g.reduce((s, e) => s + e.n, 0), efectivos: Math.round(libres + 3), estaciones: g.length, p, clara: p < 0.05 && Math.abs(rho) >= RHO_MINIMO, quintos: [0, 1, 2, 3, 4].map((q) => media(g.map((e) => e.quintos[q]))) };
    })
    .sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho));
}

/** `cambio` es la anomalía media de los meses de la fase frente al promedio de su mes; `puntos`, la de cada mes. */
export type EfectoEnso = { puntos: { mes: number; oni: number; fase: FaseEnso; cambio: number }[]; fases: { fase: FaseEnso; n: number; cambio: number }[]; /** Episodios de El Niño y de La Niña con dato: meses seguidos de la misma fase. */ eventos: { nino: number; nina: number }; prueba: Prueba | null; rho: number; meses: number };

const MESES_POR_FASE = 6;
/** Episodios de cada fase que hacen falta para compararlas: con menos, la prueba no puede distinguir el fenómeno de otra condición que coincidió. */
export const EVENTOS_POR_FASE = 4;

/** Meses sin dato que pueden faltar dentro de un episodio sin partirlo en dos. */
const VACIO_EVENTO = 3;

/** Anomalía de cada mes frente al promedio de ese mes en su estación, reunida por fase de El Niño y La Niña. */
export function efectoEnso(tablas: MesesPorAnio[], enso: Enso): EfectoEnso | null {
  const anomalias = new Map<number, number[]>();
  for (const tabla of tablas) {
    for (let mes = 0; mes < 12; mes++) {
      const xs = [...tabla].flatMap(([anio, v]) => {
        const valor = v[mes];
        return valor === null ? [] : [{ k: claveMes(anio, mes), valor }];
      });
      if (xs.length < 3) continue;
      const normal = media(xs.map((x) => x.valor));
      if (normal > 0) for (const x of xs) anomalias.set(x.k, [...(anomalias.get(x.k) ?? []), x.valor / normal - 1]);
    }
  }
  const meses = [...anomalias].flatMap(([k, xs]) => {
    const e = enso.get(k);
    return e ? [{ mes: k, ...e, cambio: media(xs) }] : [];
  });
  const fases = (["nino", "neutro", "nina"] as const).map((fase) => ({ fase, xs: meses.filter((m) => m.fase === fase).map((m) => m.cambio) })).filter((f) => f.xs.length >= MESES_POR_FASE);
  if (!["nino", "nina"].every((f) => fases.some((x) => x.fase === f))) return null;
  // Los meses de un mismo episodio se parecen entre sí: cada episodio aporta un solo valor a la prueba.
  const porEvento = (fase: FaseEnso) => {
    const eventos: { hasta: number; xs: number[] }[] = [];
    for (const m of meses.filter((x) => x.fase === fase).sort((a, b) => a.mes - b.mes)) {
      const actual = eventos.at(-1);
      if (actual && m.mes - actual.hasta <= VACIO_EVENTO) {
        actual.xs.push(m.cambio);
        actual.hasta = m.mes;
      } else eventos.push({ hasta: m.mes, xs: [m.cambio] });
    }
    return eventos.map((e) => media(e.xs));
  };
  const [ninos, ninas] = [porEvento("nino"), porEvento("nina")];
  return {
    puntos: meses,
    eventos: { nino: ninos.length, nina: ninas.length },
    fases: fases.map(({ fase, xs }) => ({ fase, n: xs.length, cambio: media(xs) })),
    prueba: ninos.length >= EVENTOS_POR_FASE && ninas.length >= EVENTOS_POR_FASE ? kruskalWallis([ninos, ninas]) : null,
    rho: pearson(rangos(meses.map((m) => m.oni)).r, rangos(meses.map((m) => m.cambio)).r),
    meses: meses.length,
  };
}

export type VariableIca7 = keyof typeof PESOS_ICA7;
/**
 * `perdida` es lo que la variable le resta al índice en promedio; `limitante`, las muestras en que fue el subíndice más bajo;
 * `medido`, la mediana del valor medido; `criticas`, las muestras con la peor calificación (ver `CRITICA`).
 */
export type AporteIca7 = { variable: VariableIca7; perdida: number; parte: number; subindice: number; limitante: number; medido: number; criticas: number };
export type AportesIca7 = { muestras: number; ica7: number; variables: AporteIca7[] };

/** Lo que se mide de cada variable: la saturación para el oxígeno y la razón entre nitrógeno y fósforo para los nutrientes. */
const MEDIDO: Record<VariableIca7, (v: VariablesIca7) => number> = {
  oxigeno: (v) => v.saturacion, sst: (v) => v.sst, dqo: (v) => v.dqo, conductividad: (v) => v.conductividad,
  nitrogenoFosforo: (v) => (v.fosforo > 0 ? v.nitrogeno / v.fosforo : NaN), ph: (v) => v.ph, coliformes: (v) => v.coliformes,
};
/** Muestra en la peor calificación: la mínima de la tabla del IDEAM donde la hay, o 0,25 de 1 en las variables continuas. */
const CRITICA: Partial<Record<VariableIca7, (v: VariablesIca7) => boolean>> = { coliformes: (v) => v.coliformes >= 1600, dqo: (v) => v.dqo > 80 };

/** Descompone la distancia entre el ICA7 y 1 en lo que resta cada variable. */
export function aportesIca7(muestras: VariablesIca7[]): AportesIca7 | null {
  if (muestras.length === 0) return null;
  const subindices = muestras.map(subindicesIca7);
  const claves = Object.keys(PESOS_ICA7) as VariableIca7[];
  const limitantes = subindices.map((s) => claves.reduce((x, k) => (s[k] < s[x] ? k : x)));
  const filas = claves.map((variable) => {
    const subindice = media(subindices.map((s) => s[variable]));
    const critica = CRITICA[variable];
    return {
      variable, subindice, perdida: PESOS_ICA7[variable] * (1 - subindice), limitante: limitantes.filter((l) => l === variable).length,
      medido: mediana(muestras.map(MEDIDO[variable]).filter(Number.isFinite)), criticas: muestras.filter((v, i) => (critica ? critica(v) : subindices[i][variable] <= 0.25)).length,
    };
  });
  const total = filas.reduce((s, f) => s + f.perdida, 0);
  return { muestras: muestras.length, ica7: 1 - total, variables: filas.map((f) => ({ ...f, parte: total > 0 ? f.perdida / total : 0 })).sort((a, b) => b.perdida - a.perdida) };
}

/** `periodo` es el periodo de retorno, en años, del día más lluvioso; `maximos`, los de cada año, de mayor a menor. */
export type Retorno = { maximos: number[]; anios: number; media: number; desviacion: number; maximo: number; periodo: number; /** Probabilidad de que el mayor valor de una serie así de larga sea al menos ese. */ azar: number; diez: number; veinticinco: number };

const ANIOS_RETORNO = 10;
/** Por debajo de esta probabilidad el máximo se señala como excepcional o por verificar. */
export const AZAR_MAXIMO = 0.05;

function ajuste(promedio: number, desviacion: number) {
  const alfa = (desviacion * Math.sqrt(6)) / Math.PI;
  return { alfa, u: promedio - 0.5772 * alfa };
}

/** Lluvia diaria que se iguala o supera, en promedio, una vez cada `anios`. */
export function lluviaDeRetorno(promedio: number, desviacion: number, anios: number): number {
  const { alfa, u } = ajuste(promedio, desviacion);
  return u - alfa * Math.log(-Math.log(1 - 1 / anios));
}

/** Distribución de Gumbel ajustada por momentos a la lluvia máxima diaria de cada año. */
export function gumbel(maximos: number[]): Retorno | null {
  if (maximos.length < ANIOS_RETORNO) return null;
  const m = media(maximos);
  const s = Math.sqrt(maximos.reduce((t, x) => t + (x - m) ** 2, 0) / (maximos.length - 1));
  if (!(s > 0)) return null;
  const { alfa, u } = ajuste(m, s);
  const maximo = Math.max(...maximos);
  const noSupera = Math.exp(-Math.exp(-(maximo - u) / alfa));
  return { maximos: [...maximos].sort((a, b) => b - a), anios: maximos.length, media: m, desviacion: s, maximo, periodo: 1 / (1 - noSupera), azar: 1 - noSupera ** maximos.length, diez: lluviaDeRetorno(m, s, 10), veinticinco: lluviaDeRetorno(m, s, 25) };
}

/** Índice de concentración de la precipitación de Oliver (1980): 8,3 si todos los meses llueve igual y 100 si llueve en uno solo. */
export const concentracion = (meses: number[]) => (100 * meses.reduce((s, x) => s + x * x, 0)) / meses.reduce((s, x) => s + x, 0) ** 2;

/** Meses en que el perfil anual, suavizado con sus vecinos, tiene un máximo por encima del promedio. */
export function temporadas(meses: number[]): number[] {
  const en = (i: number) => meses[(i + 12) % 12];
  const suave = meses.map((_, i) => (en(i - 1) + 2 * en(i) + en(i + 1)) / 4);
  const promedio = media(suave);
  return suave.flatMap((x, i) => (x > promedio && x > suave[(i + 11) % 12] && x >= suave[(i + 1) % 12] ? [i] : []));
}
