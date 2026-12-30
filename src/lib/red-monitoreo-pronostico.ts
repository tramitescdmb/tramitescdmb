import { media, type Dia } from "@/lib/red-monitoreo-estadistica";

/** Menos días medidos no cubren un año completo de estaciones secas y lluviosas. */
export const DIAS_AJUSTE = 365;
/** Meses comprobados fuera de muestra que se exigen antes de mostrar un pronóstico. */
export const MESES_COMPROBADOS = 6;
/** Reducción del error, frente a usar solo el ciclo anual, desde la que se considera que los incendios aportan. */
export const MEJORA_MINIMA = 0.1;
/** Parte de los días que debe caer dentro del intervalo. */
export const COBERTURA = 0.8;
/** Amplitudes que se prueban, de menor a mayor, hasta que el intervalo cumpla la cobertura en los días comprobados. */
const NIVELES_INTERVALO = [0.8, 0.82, 0.84, 0.86, 0.88, 0.9, 0.92, 0.94, 0.96];

/** `x` son los incendios de los días anteriores, en logaritmo: hasta 100 km de la jurisdicción, incluida ella, y entre 100 y 300 km. */
export type Par = { fecha: string; medido: number; x: number[] };
/** Con `x` vacío, el ajuste es solo el ciclo anual: la referencia que hay que superar. */
export type Ajuste = { coeficientes: number[]; dias: number };
export type Comprobacion = {
  dias: number;
  meses: number;
  /** Error absoluto medio, en la unidad del parámetro. */
  error: number;
  /** El mismo error si se usara el ciclo anual de la estación, sin los incendios. */
  errorCiclo: number;
  /** Reducción del error frente al ciclo anual: 0 es ninguna, 1 es error nulo. */
  mejora: number;
  sesgo: number;
  /** Parte de los días dentro del intervalo; null si no hubo días con qué formarlo antes. */
  cobertura: number | null;
  /** Amplitud con la que se forma el intervalo: la menor que alcanzó la cobertura en los días comprobados. */
  nivel: number;
  /** Residuos fuera de muestra, en logaritmo y ordenados: de ahí sale el intervalo. */
  residuos: number[];
  /** Promedio medido y estimado de cada mes comprobado. */
  porMes: { mes: string; medido: number; estimado: number; dias: number }[];
  /** Cada día comprobado. */
  porDia: { fecha: string; medido: number; estimado: number }[];
};
/** `riesgo` es la probabilidad de superar el límite de la norma, si el parámetro lo tiene. */
export type Estimado = { fecha: string; valor: number; bajo: number; alto: number; riesgo: number | null };

const positivo = (x: number) => Number.isFinite(x) && x > 0;

/** Días medidos con incendios conocidos. El ajuste es en logaritmos: los ceros medidos no entran. */
export function emparejar(medidos: Dia[], incendios: (fecha: string) => number[] | null): Par[] {
  return medidos
    .flatMap((d) => {
      const n = positivo(d.valor) ? incendios(d.fecha) : null;
      return n ? [{ fecha: d.fecha, medido: d.valor, x: n.map(Math.log1p) }] : [];
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function variables(fecha: string, x: number[]): number[] {
  const inicio = Date.UTC(Number(fecha.slice(0, 4)), 0, 1);
  const angulo = (2 * Math.PI * (Date.parse(fecha) - inicio)) / 86_400_000 / 365.25;
  return [1, Math.sin(angulo), Math.cos(angulo), ...x];
}

/** Eliminación de Gauss con pivote. Null si el sistema no tiene solución única. */
function resolver(a: number[][], b: number[]): number[] | null {
  const m = a.map((fila, i) => [...fila, b[i]]);
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let mayor = c;
    for (let f = c + 1; f < n; f++) if (Math.abs(m[f][c]) > Math.abs(m[mayor][c])) mayor = f;
    if (Math.abs(m[mayor][c]) < 1e-9) return null;
    [m[c], m[mayor]] = [m[mayor], m[c]];
    for (let f = 0; f < n; f++) {
      if (f === c) continue;
      const k = m[f][c] / m[c][c];
      for (let j = c; j <= n; j++) m[f][j] -= k * m[c][j];
    }
  }
  return m.map((fila, i) => fila[n] / fila[i]);
}

/** Mínimos cuadrados: ln(medido) = ciclo anual + incendios de cada distancia. */
export function ajustar(pares: Par[]): Ajuste | null {
  if (pares.length < DIAS_AJUSTE) return null;
  const k = 3 + pares[0].x.length;
  const xtx = Array.from({ length: k }, () => Array<number>(k).fill(0));
  const xty = Array<number>(k).fill(0);
  for (const p of pares) {
    const x = variables(p.fecha, p.x);
    const y = Math.log(p.medido);
    for (let i = 0; i < k; i++) {
      xty[i] += x[i] * y;
      for (let j = 0; j < k; j++) xtx[i][j] += x[i] * x[j];
    }
  }
  const coeficientes = resolver(xtx, xty);
  return coeficientes && { coeficientes, dias: pares.length };
}

const enLogaritmo = (a: Ajuste, fecha: string, x: number[]) => variables(fecha, x).reduce((s, v, i) => s + v * a.coeficientes[i], 0);

function cuantil(ordenados: number[], q: number): number {
  const i = (ordenados.length - 1) * q;
  const bajo = Math.floor(i);
  const alto = Math.ceil(i);
  return ordenados[bajo] + (ordenados[alto] - ordenados[bajo]) * (i - bajo);
}

const extremos = (residuos: number[], nivel: number) => [cuantil(residuos, (1 - nivel) / 2), cuantil(residuos, (1 + nivel) / 2)];

/**
 * Cada mes se estima solo con los días anteriores a ese mes, como ocurriría en la práctica.
 * El ciclo anual de la estación, ajustado con esos mismos días, es la referencia que hay que superar: si los
 * incendios no la superan, el pronóstico solo estaría repitiendo la temporada.
 */
export function comprobar(pares: Par[]): Comprobacion | null {
  const porMes = new Map<string, Par[]>();
  for (const p of pares) porMes.set(p.fecha.slice(0, 7), [...(porMes.get(p.fecha.slice(0, 7)) ?? []), p]);
  const errores: number[] = [];
  const ciclos: number[] = [];
  const dentro: number[][] = NIVELES_INTERVALO.map(() => []);
  let residuos: number[] = [];
  let anteriores: Par[] = [];
  const mensuales: Comprobacion["porMes"] = [];
  const diarios: Comprobacion["porDia"] = [];
  for (const [mes, dias] of [...porMes].sort(([a], [b]) => a.localeCompare(b))) {
    const a = ajustar(anteriores);
    const ciclo = ajustar(anteriores.map((p) => ({ ...p, x: [] })));
    if (a && ciclo) {
      const rangos = residuos.length >= 30 ? NIVELES_INTERVALO.map((n) => extremos(residuos, n)) : null;
      const nuevos = dias.map((d) => {
        const e = enLogaritmo(a, d.fecha, d.x);
        const r = Math.log(d.medido) - e;
        errores.push(Math.exp(e) - d.medido);
        ciclos.push(Math.abs(Math.exp(enLogaritmo(ciclo, d.fecha, [])) - d.medido));
        rangos?.forEach(([bajo, alto], i) => dentro[i].push(r >= bajo && r <= alto ? 1 : 0));
        return r;
      });
      residuos = [...residuos, ...nuevos].sort((x, y) => x - y);
      const estimados = dias.map((d) => Math.exp(enLogaritmo(a, d.fecha, d.x)));
      diarios.push(...dias.map((d, i) => ({ fecha: d.fecha, medido: d.medido, estimado: estimados[i] })));
      mensuales.push({ mes, medido: media(dias.map((d) => d.medido)), estimado: media(estimados), dias: dias.length });
    }
    anteriores = [...anteriores, ...dias];
  }
  if (!errores.length) return null;
  const error = media(errores.map(Math.abs));
  const errorCiclo = media(ciclos);
  const coberturas = dentro.map((xs) => (xs.length ? media(xs) : null));
  const primero = coberturas.findIndex((c) => c !== null && c >= COBERTURA);
  const elegido = primero >= 0 ? primero : coberturas[0] === null ? 0 : NIVELES_INTERVALO.length - 1;
  return {
    dias: errores.length,
    meses: mensuales.length,
    error,
    errorCiclo,
    mejora: errorCiclo > 0 ? 1 - error / errorCiclo : 0,
    sesgo: media(errores),
    cobertura: coberturas[elegido],
    nivel: NIVELES_INTERVALO[elegido],
    residuos,
    porMes: mensuales,
    porDia: diarios,
  };
}

/** Solo se muestra un pronóstico que, comprobado con días ya medidos, reduce el error 10 % o más frente al ciclo anual de la estación. */
export const esConfiable = (c: Comprobacion | null): c is Comprobacion => c !== null && c.meses >= MESES_COMPROBADOS && c.mejora >= MEJORA_MINIMA;

/** Cambio de la estimación por tener los incendios de `x`, y no la media de los que hubo en los días de `referencia`. Como proporción: 0,06 es 6 % más. */
export const efectoIncendios = (a: Ajuste, x: number[], referencia: Par[]): number =>
  Math.exp(x.reduce((s, v, j) => s + a.coeficientes[3 + j] * (Math.log1p(v) - media(referencia.map((p) => p.x[j]))), 0)) - 1;

/** Valor más probable (mediana) de un día, con el intervalo que dejan los errores ya observados. */
export function estimar(a: Ajuste, c: Comprobacion, fecha: string, incendios: number[], limite?: number): Estimado {
  const [bajo, alto] = extremos(c.residuos, c.nivel);
  const e = enLogaritmo(a, fecha, incendios.map(Math.log1p));
  return {
    fecha,
    valor: Math.exp(e + cuantil(c.residuos, 0.5)),
    bajo: Math.exp(e + bajo),
    alto: Math.exp(e + alto),
    riesgo: limite === undefined ? null : media(c.residuos.map((r) => (Math.exp(e + r) > limite ? 1 : 0))),
  };
}
