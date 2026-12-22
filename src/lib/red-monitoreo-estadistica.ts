import { FRACCION_MES, type Parametro } from "@/lib/red-monitoreo";

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

export type Dia = { fecha: string; valor: number };
export type Anual = { anio: number; valor: number; n: number };

export const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function mediana(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const diasDelAnio = (anio: number) => (Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1)) / 86_400_000;
const diasDelMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

/**
 * Un valor por año. Estaciones diarias: solo años con datos en el 75 % de los días; la lluvia se lleva
 * al año completo (promedio diario por los días del año). Muestreos: mediana de las muestras del año.
 */
export function resumirAnio(anio: number, promedio: number, medianaAnio: number, n: number, p: Parametro, continua: boolean): Anual | null {
  if (!continua) return { anio, valor: medianaAnio, n };
  const total = diasDelAnio(anio);
  if (n < total * FRACCION_MES) return null;
  return { anio, valor: p.acumulado ? promedio * total : promedio, n };
}

export type Tendencia = { sentido: "sube" | "baja" | "estable"; porAnio: number; desde: number; hasta: number };

export const ANIOS_TENDENCIA = 5;

/** Prueba de Mann-Kendall (95 %) y pendiente de Sen: no se dejan llevar por un solo año extremo. */
export function tendencia(anios: Anual[]): Tendencia | null {
  if (anios.length < ANIOS_TENDENCIA) return null;
  const pendientes: number[] = [];
  let s = 0;
  for (let i = 0; i < anios.length; i++) {
    for (let j = i + 1; j < anios.length; j++) {
      s += Math.sign(anios[j].valor - anios[i].valor);
      pendientes.push((anios[j].valor - anios[i].valor) / (anios[j].anio - anios[i].anio));
    }
  }
  const n = anios.length;
  const empates = new Map<number, number>();
  for (const a of anios) empates.set(a.valor, (empates.get(a.valor) ?? 0) + 1);
  const ajuste = [...empates.values()].reduce((t, k) => t + k * (k - 1) * (2 * k + 5), 0);
  const varianza = (n * (n - 1) * (2 * n + 5) - ajuste) / 18;
  const z = varianza > 0 ? (s - Math.sign(s)) / Math.sqrt(varianza) : 0;
  const porAnio = mediana(pendientes);
  const clara = Math.abs(z) >= 1.96 && porAnio !== 0;
  return { sentido: !clara ? "estable" : porAnio > 0 ? "sube" : "baja", porAnio, desde: anios[0].anio, hasta: anios[n - 1].anio };
}

export type Lectura = { texto: string; tono: "verde" | "rojo" | "cielo" | "neutro" };

/** Lo que significa la tendencia para el parámetro: más PM2.5 es peor, más oxígeno disuelto es mejor. */
export function leerTendencia(t: Tendencia | null, p: Parametro): Lectura {
  if (!t) return { texto: "Faltan años", tono: "neutro" };
  if (t.sentido === "estable") return { texto: "Sin cambio claro", tono: "neutro" };
  if (!p.mejor) return { texto: t.sentido === "sube" ? "Aumenta" : "Disminuye", tono: "cielo" };
  return (t.sentido === "sube") === (p.mejor === "mas") ? { texto: "Mejora", tono: "verde" } : { texto: "Empeora", tono: "rojo" };
}

/** Promedio de cada mes con datos en el 75 % de sus días; la lluvia se lleva al mes completo. */
export function porMesYAnio(dias: Dia[], p: Parametro): Map<number, (number | null)[]> {
  const grupos = new Map<string, number[]>();
  for (const d of dias) {
    const k = d.fecha.slice(0, 7);
    const g = grupos.get(k);
    if (g) g.push(d.valor);
    else grupos.set(k, [d.valor]);
  }
  const salida = new Map<number, (number | null)[]>();
  for (const [k, xs] of grupos) {
    const anio = Number(k.slice(0, 4));
    const mes = Number(k.slice(5));
    const total = diasDelMes(anio, mes);
    if (xs.length < total * FRACCION_MES) continue;
    if (!salida.has(anio)) salida.set(anio, Array<number | null>(12).fill(null));
    salida.get(anio)![mes - 1] = p.acumulado ? media(xs) * total : media(xs);
  }
  return new Map([...salida].sort((a, b) => a[0] - b[0]));
}

/** Mes típico: promedio de ese mes en todos los años. Solo si los doce meses tienen al menos dos años. */
export function mesTipico(meses: Map<number, (number | null)[]>): number[] | null {
  const salida: number[] = [];
  for (let m = 0; m < 12; m++) {
    const xs = [...meses.values()].map((f) => f[m]).filter((v): v is number => v !== null);
    if (xs.length < 2) return null;
    salida.push(media(xs));
  }
  return salida;
}

/** Promedio por día de la semana, de lunes a domingo. Pide al menos 20 semanas. */
export function porDiaSemana(dias: Dia[]): number[] | null {
  const grupos: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of dias) grupos[(new Date(d.fecha).getUTCDay() + 6) % 7].push(d.valor);
  return grupos.every((g) => g.length >= 20) ? grupos.map(media) : null;
}

export type Atipico = Dia & { veces: number };

/** Valores muy lejos de lo habitual (mediana y MAD, |z| ≥ 3,5, como en la minería de SINCA 1.0). */
export function atipicos(dias: Dia[], cuantos = 8): Atipico[] {
  if (dias.length < 10) return [];
  const xs = dias.map((d) => d.valor);
  const med = mediana(xs);
  const mad = mediana(xs.map((x) => Math.abs(x - med)));
  if (mad === 0 || med <= 0) return [];
  return dias
    .filter((d) => (0.6745 * Math.abs(d.valor - med)) / mad >= 3.5)
    .sort((a, b) => Math.abs(b.valor - med) - Math.abs(a.valor - med))
    .slice(0, cuantos)
    .map((d) => ({ ...d, veces: d.valor / med }));
}

export type EfectoLluvia = { conLluvia: number; sinLluvia: number; diasCon: number; diasSin: number };

/** Compara el parámetro en días con lluvia (1 mm o más) y sin ella, en la misma estación. */
export function efectoLluvia(dias: Dia[], lluvia: Dia[]): EfectoLluvia | null {
  const mm = new Map(lluvia.map((d) => [d.fecha, d.valor]));
  const con: number[] = [];
  const sin: number[] = [];
  for (const d of dias) {
    const l = mm.get(d.fecha);
    if (l !== undefined) (l >= 1 ? con : sin).push(d.valor);
  }
  return con.length >= 30 && sin.length >= 30 ? { conLluvia: media(con), sinLluvia: media(sin), diasCon: con.length, diasSin: sin.length } : null;
}

/** Posiciones con el valor más alto; los que están a menos del 3 % cuentan como empate. Más de tres empatados no destacan. */
export function masAltos(xs: number[]): number[] {
  const tope = Math.max(...xs);
  const r = xs.flatMap((x, i) => (x >= tope * 0.97 ? [i] : []));
  return r.length <= 3 ? r : [];
}

function masBajos(xs: number[]): number[] {
  const piso = Math.min(...xs);
  const r = xs.flatMap((x, i) => (x <= piso * 1.03 ? [i] : []));
  return r.length <= 3 ? r : [];
}

const enLista = (xs: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(xs);

function fraseExtremos(xs: number[], nombres: string[], singular: string, plural: string, articulo: string): string | null {
  const diferencia = 1 - Math.min(...xs) / Math.max(...xs);
  if (!(diferencia >= 0.05)) return null;
  const parte = (indices: number[], cual: string) =>
    indices.length === 0 ? null : `${indices.length === 1 ? `${singular} más ${cual} suele ser` : `${plural} más ${cual}s suelen ser`} ${enLista(indices.map((i) => articulo + nombres[i]))}`;
  const partes = [parte(masAltos(xs), "alto"), parte(masBajos(xs), "bajo")].filter((x) => x !== null);
  if (partes.length === 0) return null;
  const frase = partes.join("; ");
  return `${frase[0].toUpperCase()}${frase.slice(1)}. Entre el más alto y el más bajo hay ${porcentaje(diferencia)} de diferencia.`;
}

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });
const porcentaje = (n: number) => `${Math.round(n * 100)} %`;

/** Los resultados en frases cortas. Una diferencia menor del 5 % no se cuenta como hallazgo. */
export function hallazgos(
  p: Parametro,
  r: { anios: Anual[]; tendencia: Tendencia | null; mes: number[] | null; semana: number[] | null; lluvia: EfectoLluvia | null },
): string[] {
  const frases: string[] = [];
  const unidad = p.unidad ? ` ${p.unidad}` : "";
  const t = r.tendencia;
  if (t) {
    const lectura = leerTendencia(t, p).texto.toLowerCase();
    frases.push(
      t.sentido === "estable"
        ? `Entre ${t.desde} y ${t.hasta} no hay un cambio claro.`
        : `Entre ${t.desde} y ${t.hasta} ${lectura}: ${t.sentido} cerca de ${numero(Math.abs(t.porAnio))}${p.codigo === "ICA" ? " puntos" : unidad} por año.`,
    );
  }
  const mes = r.mes && fraseExtremos(r.mes, MESES, "el mes", "los meses", "");
  if (mes) frases.push(mes);
  const semana = r.semana && fraseExtremos(r.semana, DIAS_SEMANA, "el día de la semana", "los días de la semana", "el ");
  if (semana) frases.push(semana);
  if (r.lluvia) {
    const cambio = r.lluvia.conLluvia / r.lluvia.sinLluvia - 1;
    if (Math.abs(cambio) >= 0.05) frases.push(`En los días con lluvia el valor es ${porcentaje(Math.abs(cambio))} ${cambio < 0 ? "menor" : "mayor"} que en los días sin lluvia.`);
  }
  return frases;
}

// ─── Calidad del agua ───────────────────────────────────────────────────────

export const CATEGORIAS_AGUA = [
  { nombre: "Pésima", hasta: 20, rango: "0 a 20", fondo: "#c62828", texto: "#ffffff" },
  { nombre: "Inadecuada", hasta: 37, rango: "20 a 37", fondo: "#f57c00", texto: "#000000" },
  { nombre: "Dudosa", hasta: 52, rango: "37 a 52", fondo: "#fdd835", texto: "#000000" },
  { nombre: "Buena", hasta: 79, rango: "52 a 79", fondo: "#43a047", texto: "#000000" },
  { nombre: "Óptima", hasta: Infinity, rango: "79 a 100", fondo: "#1565c0", texto: "#ffffff" },
] as const;

export const categoriaAgua = (ica: number) => CATEGORIAS_AGUA.findIndex((c) => ica < c.hasta);
