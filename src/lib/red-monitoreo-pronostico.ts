import { media, type Dia } from "@/lib/red-monitoreo-estadistica";

/** Menos días en común con el modelo no cubren un año completo de estaciones secas y lluviosas. */
export const DIAS_AJUSTE = 365;
/** Meses comprobados fuera de muestra que se exigen antes de mostrar un pronóstico. */
export const MESES_COMPROBADOS = 6;
/** Parte de los días que debe caer dentro del intervalo. */
export const COBERTURA = 0.8;

export type Par = { fecha: string; medido: number; modelo: number };
export type Ajuste = { coeficientes: number[]; dias: number };
export type Comprobacion = {
  dias: number;
  meses: number;
  /** Error absoluto medio, en la unidad del parámetro. */
  error: number;
  /** El mismo error si solo se usara el promedio histórico del mes. */
  errorHistorico: number;
  /** Reducción del error frente al promedio histórico: 0 es ninguna, 1 es error nulo. */
  mejora: number;
  sesgo: number;
  /** Parte de los días dentro del intervalo; null si no hubo días con qué formarlo antes. */
  cobertura: number | null;
  /** Residuos fuera de muestra, en logaritmo y ordenados: de ahí sale el intervalo. */
  residuos: number[];
};
export type Estimado = { fecha: string; valor: number; bajo: number; alto: number };

const positivo = (x: number) => Number.isFinite(x) && x > 0;

/** Días con medición y con modelo. El ajuste es en logaritmos: los ceros no entran. */
export function emparejar(medidos: Dia[], modelo: Dia[]): Par[] {
  const porFecha = new Map(modelo.map((d) => [d.fecha, d.valor]));
  return medidos
    .flatMap((d) => {
      const m = porFecha.get(d.fecha);
      return m !== undefined && positivo(m) && positivo(d.valor) ? [{ fecha: d.fecha, medido: d.valor, modelo: m }] : [];
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function variables(fecha: string, modelo: number): number[] {
  const inicio = Date.UTC(Number(fecha.slice(0, 4)), 0, 1);
  const angulo = (2 * Math.PI * (Date.parse(fecha) - inicio)) / 86_400_000 / 365.25;
  return [1, Math.log(modelo), Math.sin(angulo), Math.cos(angulo)];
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

/** Mínimos cuadrados: ln(medido) = a + b·ln(modelo) + ciclo anual. */
export function ajustar(pares: Par[]): Ajuste | null {
  if (pares.length < DIAS_AJUSTE) return null;
  const xtx = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  const xty = [0, 0, 0, 0];
  for (const p of pares) {
    const x = variables(p.fecha, p.modelo);
    const y = Math.log(p.medido);
    for (let i = 0; i < 4; i++) {
      xty[i] += x[i] * y;
      for (let j = 0; j < 4; j++) xtx[i][j] += x[i] * x[j];
    }
  }
  const coeficientes = resolver(xtx, xty);
  return coeficientes && { coeficientes, dias: pares.length };
}

const enLogaritmo = (a: Ajuste, fecha: string, modelo: number) => variables(fecha, modelo).reduce((s, x, i) => s + x * a.coeficientes[i], 0);

function cuantil(ordenados: number[], q: number): number {
  const i = (ordenados.length - 1) * q;
  const bajo = Math.floor(i);
  const alto = Math.ceil(i);
  return ordenados[bajo] + (ordenados[alto] - ordenados[bajo]) * (i - bajo);
}

const extremos = (residuos: number[]) => [cuantil(residuos, (1 - COBERTURA) / 2), cuantil(residuos, (1 + COBERTURA) / 2)];

/**
 * Cada mes se estima solo con los días anteriores a ese mes, como ocurriría en la práctica.
 * El promedio histórico del mes, con esos mismos días, es la referencia que hay que superar.
 */
export function comprobar(pares: Par[]): Comprobacion | null {
  const porMes = new Map<string, Par[]>();
  for (const p of pares) porMes.set(p.fecha.slice(0, 7), [...(porMes.get(p.fecha.slice(0, 7)) ?? []), p]);
  const errores: number[] = [];
  const historicos: number[] = [];
  const dentro: number[] = [];
  let residuos: number[] = [];
  let anteriores: Par[] = [];
  let meses = 0;
  for (const [mes, dias] of [...porMes].sort(([a], [b]) => a.localeCompare(b))) {
    const a = ajustar(anteriores);
    const mismoMes = anteriores.filter((p) => p.fecha.slice(5, 7) === mes.slice(5));
    if (a && mismoMes.length) {
      const promedio = media(mismoMes.map((p) => p.medido));
      const rango = residuos.length >= 30 ? extremos(residuos) : null;
      const nuevos = dias.map((d) => {
        const e = enLogaritmo(a, d.fecha, d.modelo);
        const r = Math.log(d.medido) - e;
        errores.push(Math.exp(e) - d.medido);
        historicos.push(Math.abs(promedio - d.medido));
        if (rango) dentro.push(r >= rango[0] && r <= rango[1] ? 1 : 0);
        return r;
      });
      residuos = [...residuos, ...nuevos].sort((x, y) => x - y);
      meses++;
    }
    anteriores = [...anteriores, ...dias];
  }
  if (!errores.length) return null;
  const error = media(errores.map(Math.abs));
  const errorHistorico = media(historicos);
  return {
    dias: errores.length,
    meses,
    error,
    errorHistorico,
    mejora: errorHistorico > 0 ? 1 - error / errorHistorico : 0,
    sesgo: media(errores),
    cobertura: dentro.length ? media(dentro) : null,
    residuos,
  };
}

/** Solo se muestra un pronóstico que, comprobado con días ya medidos, supera al promedio histórico del mes. */
export const esConfiable = (c: Comprobacion | null): c is Comprobacion => c !== null && c.meses >= MESES_COMPROBADOS && c.mejora > 0;

/** Valor más probable (mediana) de cada día, con el intervalo que dejan los errores ya observados. */
export function estimar(a: Ajuste, c: Comprobacion, modelo: Dia[]): Estimado[] {
  const [bajo, alto] = extremos(c.residuos);
  const centro = cuantil(c.residuos, 0.5);
  return modelo
    .filter((d) => positivo(d.valor))
    .map((d) => {
      const e = enLogaritmo(a, d.fecha, d.valor);
      return { fecha: d.fecha, valor: Math.exp(e + centro), bajo: Math.exp(e + bajo), alto: Math.exp(e + alto) };
    });
}
