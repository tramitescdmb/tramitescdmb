/**
 * Índice Oceánico de El Niño (ONI) de la NOAA: anomalía de la temperatura del mar en la región Niño 3.4, en °C, promedio
 * de tres meses centrado en cada mes. https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt
 * Copia de respaldo con los valores desde 1979: `oniVigente` usa los de la NOAA cuando el servidor los alcanza.
 */
const ONI: Record<number, number[]> = {
  1979: [0.19, 0.21, 0.29, 0.32, 0.29, 0.14, 0.09, 0.22, 0.34, 0.47, 0.5, 0.64],
  1980: [0.62, 0.47, 0.35, 0.34, 0.45, 0.4, 0.18, -0.06, -0.17, -0.07, 0.08, -0.05],
  1981: [-0.27, -0.42, -0.41, -0.27, -0.28, -0.27, -0.28, -0.23, -0.08, -0.16, -0.19, -0.14],
  1982: [-0.05, 0.02, 0.07, 0.34, 0.65, 0.73, 0.78, 0.99, 1.45, 1.82, 2.03, 2.12],
  1983: [2.14, 1.91, 1.52, 1.23, 0.95, 0.62, 0.25, -0.06, -0.43, -0.76, -0.96, -0.89],
  1984: [-0.63, -0.51, -0.38, -0.47, -0.55, -0.52, -0.39, -0.22, -0.32, -0.62, -0.95, -1.06],
  1985: [-1.01, -0.86, -0.85, -0.8, -0.79, -0.6, -0.44, -0.33, -0.31, -0.3, -0.28, -0.36],
  1986: [-0.4, -0.38, -0.25, -0.17, -0.09, 0.02, 0.24, 0.46, 0.64, 0.86, 1.06, 1.21],
  1987: [1.18, 1.13, 1.02, 0.94, 0.95, 1.11, 1.3, 1.46, 1.49, 1.41, 1.2, 1],
  1988: [0.63, 0.37, -0.03, -0.45, -0.99, -1.3, -1.3, -1.14, -1.27, -1.54, -1.81, -1.85],
  1989: [-1.64, -1.38, -1.09, -0.85, -0.61, -0.4, -0.37, -0.36, -0.33, -0.25, -0.12, -0.04],
  1990: [0.18, 0.19, 0.3, 0.27, 0.25, 0.25, 0.26, 0.32, 0.31, 0.27, 0.31, 0.34],
  1991: [0.35, 0.26, 0.23, 0.29, 0.49, 0.63, 0.77, 0.67, 0.72, 0.83, 1.18, 1.43],
  1992: [1.54, 1.5, 1.4, 1.3, 1.08, 0.72, 0.35, 0.08, -0.15, -0.22, -0.24, -0.05],
  1993: [0.13, 0.31, 0.5, 0.73, 0.76, 0.56, 0.28, 0.22, 0.2, 0.2, 0.2, 0.19],
  1994: [0.07, 0, 0.04, 0.17, 0.25, 0.23, 0.3, 0.3, 0.47, 0.66, 0.93, 0.97],
  1995: [0.88, 0.65, 0.46, 0.19, 0.03, -0.11, -0.3, -0.55, -0.81, -0.97, -1.05, -1.01],
  1996: [-0.88, -0.7, -0.52, -0.36, -0.25, -0.24, -0.22, -0.27, -0.3, -0.33, -0.39, -0.41],
  1997: [-0.41, -0.26, -0.03, 0.3, 0.71, 1.13, 1.48, 1.79, 2.04, 2.24, 2.34, 2.37],
  1998: [2.22, 1.91, 1.4, 1.03, 0.4, -0.08, -0.63, -0.83, -1.02, -1.12, -1.31, -1.47],
  1999: [-1.51, -1.25, -0.93, -0.8, -0.79, -0.84, -0.9, -0.94, -1, -1.13, -1.35, -1.53],
  2000: [-1.47, -1.26, -0.98, -0.81, -0.67, -0.62, -0.48, -0.4, -0.42, -0.54, -0.76, -0.78],
  2001: [-0.76, -0.54, -0.43, -0.29, -0.19, -0.08, -0.05, -0.13, -0.15, -0.26, -0.33, -0.32],
  2002: [-0.15, 0.07, 0.11, 0.15, 0.3, 0.45, 0.57, 0.63, 0.78, 0.99, 1.19, 1.08],
  2003: [0.9, 0.59, 0.38, -0.01, -0.18, -0.13, 0.09, 0.14, 0.23, 0.23, 0.29, 0.29],
  2004: [0.34, 0.27, 0.19, 0.1, 0.12, 0.22, 0.39, 0.54, 0.58, 0.61, 0.64, 0.71],
  2005: [0.62, 0.55, 0.4, 0.37, 0.27, 0.09, -0.04, -0.14, -0.11, -0.27, -0.57, -0.82],
  2006: [-0.86, -0.8, -0.63, -0.45, -0.19, -0.05, 0.12, 0.33, 0.54, 0.71, 0.88, 0.88],
  2007: [0.62, 0.19, -0.12, -0.32, -0.34, -0.41, -0.49, -0.77, -1.05, -1.38, -1.57, -1.72],
  2008: [-1.76, -1.61, -1.37, -1.05, -0.85, -0.56, -0.33, -0.2, -0.25, -0.36, -0.57, -0.79],
  2009: [-0.89, -0.84, -0.63, -0.35, 0.03, 0.34, 0.5, 0.56, 0.66, 0.92, 1.31, 1.5],
  2010: [1.47, 1.21, 0.88, 0.38, -0.16, -0.66, -0.98, -1.24, -1.43, -1.54, -1.57, -1.48],
  2011: [-1.29, -1.06, -0.85, -0.68, -0.5, -0.34, -0.37, -0.5, -0.76, -0.94, -1.02, -0.92],
  2012: [-0.71, -0.56, -0.44, -0.35, -0.18, 0.03, 0.28, 0.39, 0.37, 0.28, 0.13, -0.03],
  2013: [-0.24, -0.28, -0.23, -0.2, -0.3, -0.38, -0.45, -0.34, -0.32, -0.14, -0.12, -0.11],
  2014: [-0.24, -0.21, -0.02, 0.25, 0.35, 0.22, 0.07, 0.07, 0.24, 0.51, 0.7, 0.8],
  2015: [0.73, 0.65, 0.72, 0.86, 1.04, 1.19, 1.44, 1.73, 2.02, 2.28, 2.45, 2.59],
  2016: [2.5, 2.21, 1.69, 1.11, 0.57, 0.09, -0.19, -0.34, -0.42, -0.51, -0.49, -0.37],
  2017: [-0.08, 0.08, 0.27, 0.32, 0.35, 0.32, 0.14, -0.07, -0.23, -0.44, -0.61, -0.76],
  2018: [-0.71, -0.67, -0.55, -0.35, -0.07, 0.13, 0.2, 0.3, 0.52, 0.82, 1.04, 1.05],
  2019: [0.99, 0.94, 0.87, 0.82, 0.71, 0.59, 0.38, 0.2, 0.31, 0.51, 0.72, 0.75],
  2020: [0.71, 0.66, 0.57, 0.33, 0.04, -0.18, -0.29, -0.43, -0.77, -1, -1.11, -1.06],
  2021: [-0.99, -0.85, -0.74, -0.56, -0.4, -0.31, -0.35, -0.46, -0.64, -0.77, -0.91, -0.83],
  2022: [-0.76, -0.68, -0.77, -0.86, -0.83, -0.73, -0.7, -0.78, -0.87, -0.89, -0.82, -0.7],
  2023: [-0.55, -0.33, -0.11, 0.19, 0.46, 0.73, 1, 1.25, 1.5, 1.74, 1.9, 1.99],
  2024: [1.84, 1.53, 1.18, 0.77, 0.43, 0.18, 0.06, -0.04, -0.12, -0.19, -0.29, -0.43],
  2025: [-0.46, -0.22, -0.08, 0.02, -0.04, -0.02, -0.11, -0.26, -0.43, -0.57, -0.61, -0.6],
  2026: [-0.39, -0.21, 0.11, 0.46, 0.95, 1.39, 1.8, 2.16, 2.5, 2.7],
};

export type FaseEnso = "nino" | "neutro" | "nina";
export const FASES_ENSO: Record<FaseEnso, string> = { nino: "El Niño", neutro: "Neutro", nina: "La Niña" };

/** Valor del ONI y fase de cada mes. La clave es `claveMes`. */
export type Enso = Map<number, { oni: number; fase: FaseEnso }>;

export const claveMes = (anio: number, mes: number) => anio * 12 + mes;

/** Criterio de la NOAA: hay episodio con cinco trimestres móviles seguidos o más en ±0,5 °C, con el índice a un decimal. */
export function fasesEnso(valores: Map<number, number>): Enso {
  const meses = [...valores].sort((a, b) => a[0] - b[0]);
  const signo = (v: number) => {
    const r = Math.round(v * 10) / 10;
    return r >= 0.5 ? 1 : r <= -0.5 ? -1 : 0;
  };
  const salida: Enso = new Map();
  for (let i = 0; i < meses.length; ) {
    const s = signo(meses[i][1]);
    let j = i + 1;
    while (j < meses.length && signo(meses[j][1]) === s && meses[j][0] === meses[j - 1][0] + 1) j++;
    const fase: FaseEnso = s === 0 || j - i < 5 ? "neutro" : s > 0 ? "nino" : "nina";
    for (let k = i; k < j; k++) salida.set(meses[k][0], { oni: meses[k][1], fase });
    i = j;
  }
  return salida;
}

const TRIMESTRES = ["DJF", "JFM", "FMA", "MAM", "AMJ", "MJJ", "JJA", "JAS", "ASO", "SON", "OND", "NDJ"];

/** Lee el archivo de la NOAA: trimestre, año, temperatura y anomalía por línea. */
export function leerOni(texto: string): Map<number, number> {
  const salida = new Map<number, number>();
  for (const linea of texto.split("\n")) {
    const [trimestre, anio, , anomalia] = linea.trim().split(/\s+/);
    const mes = TRIMESTRES.indexOf(trimestre);
    const oni = Number(anomalia);
    if (mes >= 0 && Number(anio) >= 1950 && anomalia && Math.abs(oni) < 5) salida.set(claveMes(Number(anio), mes), oni);
  }
  return salida;
}

const respaldo = () => new Map(Object.entries(ONI).flatMap(([anio, xs]) => xs.map((x, mes) => [claveMes(Number(anio), mes), x] as const)));

export const ensoDeRespaldo = () => fasesEnso(respaldo());

const FUENTE = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt";
const UN_DIA = 86_400_000;
const UNA_HORA = 3_600_000;
/** Una sola copia por proceso: cada pantalla carga su propio módulo. */
const memoria = globalThis as unknown as { oniNoaa?: { enso: Enso; proxima: number } };

async function consultar(guardado: { enso: Enso; proxima: number }): Promise<void> {
  try {
    const r = await fetch(FUENTE, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`La NOAA respondió ${r.status}`);
    const valores = respaldo();
    for (const [k, v] of leerOni(await r.text())) valores.set(k, v);
    guardado.enso = fasesEnso(valores);
  } catch (e) {
    // Se conserva lo último que se leyó.
    guardado.proxima = Date.now() + UNA_HORA;
    console.error("Índice ONI: sin respuesta de la NOAA", e);
  }
}

/** El índice se publica una vez al mes: se consulta una vez al día, y si la NOAA no responde, una hora después. Ninguna pantalla espera la respuesta. */
export function oniVigente(): Enso {
  const guardado = (memoria.oniNoaa ??= { enso: ensoDeRespaldo(), proxima: 0 });
  if (guardado.proxima < Date.now()) {
    guardado.proxima = Date.now() + UN_DIA;
    void consultar(guardado);
  }
  return guardado.enso;
}
