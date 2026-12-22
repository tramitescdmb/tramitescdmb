/**
 * Índice de calidad del agua del IDEAM con siete variables (ICA7), de 0 a 1.
 * Subíndices, pesos y categorías: hoja metodológica del IDEAM, «Índice de calidad del agua en corrientes superficiales».
 */

export type VariablesIca7 = {
  /** Porcentaje de saturación de oxígeno. */
  saturacion: number;
  /** Sólidos suspendidos totales, mg/L. */
  sst: number;
  /** Demanda química de oxígeno, mg/L. */
  dqo: number;
  /** Conductividad eléctrica, µS/cm. */
  conductividad: number;
  /** Nitrógeno total, mg/L. */
  nitrogeno: number;
  /** Fósforo total, mg/L. */
  fosforo: number;
  ph: number;
  /** Coliformes fecales, NMP/100 mL. */
  coliformes: number;
};

export const PESOS_ICA7 = {
  oxigeno: 0.16,
  sst: 0.14,
  dqo: 0.14,
  conductividad: 0.14,
  nitrogenoFosforo: 0.14,
  ph: 0.14,
  coliformes: 0.14,
} as const;

export type SubindicesIca7 = Record<keyof typeof PESOS_ICA7, number>;

const acotar = (v: number) => Math.min(1, Math.max(0, v));

export function subindicesIca7(v: VariablesIca7): SubindicesIca7 {
  const razon = v.fosforo > 0 ? v.nitrogeno / v.fosforo : Infinity;
  return {
    oxigeno: acotar(v.saturacion > 100 ? 2 - 0.01 * v.saturacion : 0.01 * v.saturacion),
    sst: v.sst <= 4.5 ? 1 : v.sst >= 320 ? 0 : acotar(1.02 - 0.003 * v.sst),
    dqo: v.dqo <= 20 ? 0.91 : v.dqo <= 25 ? 0.71 : v.dqo <= 40 ? 0.51 : v.dqo <= 80 ? 0.26 : 0.125,
    conductividad: v.conductividad <= 0 ? 1 : acotar(1 - 10 ** (-3.26 + 1.34 * Math.log10(v.conductividad))),
    nitrogenoFosforo: razon > 20 || razon <= 5 ? 0.15 : razon <= 10 ? 0.35 : razon < 15 ? 0.6 : 0.8,
    ph:
      v.ph < 4 || v.ph > 11
        ? 0.1
        : v.ph <= 7
          ? acotar(0.02628419 * Math.exp(0.520025 * v.ph))
          : v.ph <= 8
            ? 1
            : Math.exp(-0.5187742 * (v.ph - 8)),
    coliformes:
      v.coliformes < 50 ? 0.98 : v.coliformes < 1600 ? 0.98 * Math.exp(-9.917754e-4 * (v.coliformes - 50)) : 0.1,
  };
}

/** Suma ponderada de los siete subíndices. Sin las siete variables no hay índice. */
export function ica7(v: { [K in keyof VariablesIca7]: number | null }): number | null {
  if (Object.values(v).some((x) => x === null || !Number.isFinite(x) || x < 0)) return null;
  const s = subindicesIca7(v as VariablesIca7);
  return (Object.keys(PESOS_ICA7) as (keyof SubindicesIca7)[]).reduce((t, k) => t + PESOS_ICA7[k] * s[k], 0);
}
