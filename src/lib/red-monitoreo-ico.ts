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
  { nombre: "Baja", max: 0.4, rango: "mayor de 0,20 a 0,40", fondo: "#249406", texto: "#ffffff" },
  { nombre: "Media", max: 0.6, rango: "mayor de 0,40 a 0,60", fondo: "#ffff00", texto: "#000000" },
  { nombre: "Alta", max: 0.8, rango: "mayor de 0,60 a 0,80", fondo: "#ff9900", texto: "#000000" },
  { nombre: "Muy alta", max: 1, rango: "mayor de 0,80 a 1,00", fondo: "#cc0000", texto: "#ffffff" },
] as const;

/** Con el valor sin redondear, como los informes anuales de la CDMB: 0,604 se muestra 0,60 y es «Alta». El margen absorbe el error de coma flotante. */
export function gradoIco(ico: number) {
  return GRADOS_ICO.find((g) => ico <= g.max + 1e-9) ?? GRADOS_ICO[GRADOS_ICO.length - 1];
}

const formula = String.raw;

/** Qué mide cada índice y cómo se calcula, en el orden de los informes de la CDMB. Las fórmulas van en LaTeX. */
export const EXPLICACION_ICO = [
  {
    sigla: "ICOMI",
    nombre: "Contaminación por mineralización",
    mide: "Presencia de sales minerales disueltas. Es el promedio de los índices de conductividad, dureza y alcalinidad.",
    formulas: [
      formula`\text{ICOMI} = \frac{1}{3}\left(I_{\text{conductividad}} + I_{\text{dureza}} + I_{\text{alcalinidad}}\right)`,
      formula`\log_{10} I_{\text{conductividad}} = -3{,}26 + 1{,}34 \log_{10} C`,
      formula`\log_{10} I_{\text{dureza}} = -9{,}09 + 4{,}40 \log_{10} D`,
      formula`I_{\text{alcalinidad}} = -0{,}25 + 0{,}005\,A`,
    ],
    donde: "C: conductividad, en µS/cm; más de 270 vale 1. D: dureza, en mg/L; menos de 30 vale 0 y más de 110 vale 1. A: alcalinidad, en mg/L; menos de 50 vale 0 y más de 250 vale 1.",
  },
  {
    sigla: "ICOMO",
    nombre: "Contaminación por materia orgánica",
    mide: "Carga orgánica, como la de vertimientos domésticos y pecuarios. Es el promedio de los índices de DBO5, coliformes totales y saturación de oxígeno.",
    formulas: [
      formula`\text{ICOMO} = \frac{1}{3}\left(I_{\text{DBO}} + I_{\text{coliformes}} + I_{\text{oxígeno}}\right)`,
      formula`I_{\text{DBO}} = -0{,}05 + 0{,}70 \log_{10} \text{DBO}`,
      formula`I_{\text{coliformes}} = -1{,}44 + 0{,}56 \log_{10} \text{CT}`,
      formula`I_{\text{oxígeno}} = 1 - 0{,}01\,\text{OD}`,
    ],
    donde: "DBO: en mg/L; menos de 2 vale 0 y más de 30 vale 1. CT: coliformes totales, en NMP/100 mL; menos de 500 vale 0 y más de 20.000 vale 1. OD: porcentaje de saturación de oxígeno; más de 100 vale 0.",
  },
  {
    sigla: "ICOSUS",
    nombre: "Contaminación por sólidos suspendidos",
    mide: "Material en suspensión, ligado a compuestos inorgánicos. Se calcula con la concentración de sólidos suspendidos.",
    formulas: [formula`\text{ICOSUS} = -0{,}02 + 0{,}003\,\text{SST}`],
    donde: "SST: sólidos suspendidos, en mg/L; menos de 10 vale 0 y más de 340 vale 1.",
  },
  {
    sigla: "ICOTRO",
    nombre: "Contaminación trófica",
    mide: "Enriquecimiento del agua con nutrientes, que favorece el crecimiento excesivo de algas. Es el estado trófico según el fósforo total.",
    formulas: [],
    donde: "No es un número de 0 a 1: la concentración de fósforo total, en mg/L, define la categoría.",
  },
] as const;

export const ESTADOS_ICOTRO = [
  { nombre: "Oligotrófico", rango: "Menor de 0,01", fondo: "#0f45f1", texto: "#ffffff" },
  { nombre: "Mesotrófico", rango: "0,01 a 0,02", fondo: "#249406", texto: "#ffffff" },
  { nombre: "Eutrófico", rango: "Mayor de 0,02 y hasta 1", fondo: "#ff9900", texto: "#000000" },
  { nombre: "Hipereutrófico", rango: "Mayor de 1", fondo: "#cc0000", texto: "#ffffff" },
] as const;

export const textoFosforo = (mgL: number) => mgL.toLocaleString("es-CO", { maximumFractionDigits: 3 });

/**
 * El fósforo total más bajo que se repite en los resultados, en mg/L. Puede ser el límite del laboratorio: si lo es, un punto con ese valor no
 * se puede declarar mejor que eutrófico, cuyo corte es 0,02. Falta que el laboratorio lo confirme.
 */
export const FOSFORO_MINIMO = 0.05;
export function notaFosforo(medias: number[]): string {
  const n = medias.filter((v) => Math.round(v * 1000) / 1000 <= FOSFORO_MINIMO).length;
  return n ? ` En ${n} ${n === 1 ? "el estado no es concluyente: su" : "de ellos el estado no es concluyente: su"} fósforo es de ${textoFosforo(FOSFORO_MINIMO)} mg/L o menos, el valor más bajo que se repite en los resultados y que puede corresponder al límite del laboratorio.` : "";
}

/** Estado trófico por fósforo total, en mg/L, con las tres cifras decimales que se muestran. */
export function estadoIcotro(fosforo: number) {
  const p = Math.round(fosforo * 1000) / 1000;
  return ESTADOS_ICOTRO[p < 0.01 ? 0 : p <= 0.02 ? 1 : p <= 1 ? 2 : 3];
}
