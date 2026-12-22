/**
 * Índices de contaminación del agua (ICO) de Ramírez, Restrepo y Viña (1997), «Cuatro índices de contaminación para caracterización de aguas continentales».
 * De 0 (sin contaminación) a 1 (contaminación muy alta). El ICOTRO no es un número: es el estado trófico según el fósforo total.
 */

const acotar = (v: number) => Math.min(1, Math.max(0, v));
const potencia = (a: number, b: number, x: number) => (x <= 0 ? 0 : 10 ** (a + b * Math.log10(x)));
const validas = (xs: (number | null)[]): xs is number[] => xs.every((x) => x !== null && Number.isFinite(x) && x >= 0);
const promedio = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Mineralización. Conductividad en µS/cm; dureza y alcalinidad en mg/L. */
export function icomi(conductividad: number | null, dureza: number | null, alcalinidad: number | null): number | null {
  const v = [conductividad, dureza, alcalinidad];
  if (!validas(v)) return null;
  const [c, d, a] = v;
  return promedio([
    c > 270 ? 1 : acotar(potencia(-3.26, 1.34, c)),
    d > 110 ? 1 : d < 30 ? 0 : acotar(potencia(-9.09, 4.4, d)),
    a > 250 ? 1 : a < 50 ? 0 : acotar(-0.25 + 0.005 * a),
  ]);
}

/** Materia orgánica. DBO5 en mg/L, coliformes totales en NMP/100 mL y oxígeno en porcentaje de saturación. */
export function icomo(dbo5: number | null, coliformesTotales: number | null, saturacion: number | null): number | null {
  const v = [dbo5, coliformesTotales, saturacion];
  if (!validas(v)) return null;
  const [d, c, o] = v;
  return promedio([
    d > 30 ? 1 : d < 2 ? 0 : acotar(-0.05 + 0.7 * Math.log10(d)),
    c > 20_000 ? 1 : c < 500 ? 0 : acotar(-1.44 + 0.56 * Math.log10(c)),
    acotar(1 - 0.01 * o),
  ]);
}

/** Sólidos suspendidos, en mg/L. */
export function icosus(sst: number | null): number | null {
  const v = [sst];
  if (!validas(v)) return null;
  return v[0] > 340 ? 1 : v[0] < 10 ? 0 : acotar(-0.02 + 0.003 * v[0]);
}

export const GRADOS_ICO = [
  { nombre: "Ninguna", max: 0.2, rango: "0 a 0,20", fondo: "#0f45f1", texto: "#ffffff" },
  { nombre: "Baja", max: 0.4, rango: "0,21 a 0,40", fondo: "#249406", texto: "#ffffff" },
  { nombre: "Media", max: 0.6, rango: "0,41 a 0,60", fondo: "#ffff00", texto: "#000000" },
  { nombre: "Alta", max: 0.8, rango: "0,61 a 0,80", fondo: "#ff9900", texto: "#000000" },
  { nombre: "Muy alta", max: 1, rango: "0,81 a 1,00", fondo: "#cc0000", texto: "#ffffff" },
] as const;

/** El índice se redondea a dos decimales, como se muestra, antes de ubicarlo. */
export function gradoIco(ico: number) {
  const v = Math.round(ico * 100) / 100;
  return GRADOS_ICO.find((g) => v <= g.max) ?? GRADOS_ICO[GRADOS_ICO.length - 1];
}

export const ESTADOS_ICOTRO = [
  { nombre: "Oligotrófico", rango: "Menor de 0,01", fondo: "#0f45f1", texto: "#ffffff" },
  { nombre: "Mesotrófico", rango: "0,01 a 0,02", fondo: "#249406", texto: "#ffffff" },
  { nombre: "Eutrófico", rango: "Mayor de 0,02 y hasta 1", fondo: "#ff9900", texto: "#000000" },
  { nombre: "Hipereutrófico", rango: "Mayor de 1", fondo: "#cc0000", texto: "#ffffff" },
] as const;

export const textoFosforo = (mgL: number) => mgL.toLocaleString("es-CO", { maximumFractionDigits: 3 });

/** Estado trófico por fósforo total, en mg/L, con las tres cifras decimales que se muestran. */
export function estadoIcotro(fosforo: number) {
  const p = Math.round(fosforo * 1000) / 1000;
  return ESTADOS_ICOTRO[p < 0.01 ? 0 : p <= 0.02 ? 1 : p <= 1 ? 2 : 3];
}
