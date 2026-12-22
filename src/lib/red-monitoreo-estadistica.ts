import { FRACCION_MES, sumarDias, type Parametro } from "@/lib/red-monitoreo";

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

export function resumirAnio(anio: number, promedio: number, medianaAnio: number, n: number, p: Parametro, continua: boolean): Anual | null {
  if (!continua) return { anio, valor: medianaAnio, n };
  const total = diasDelAnio(anio);
  if (n < total * FRACCION_MES) return null;
  return { anio, valor: p.acumulado ? promedio * total : promedio, n };
}

export type Tendencia = { sentido: "sube" | "baja" | "estable"; porAnio: number; desde: number; hasta: number; p: number; anios: number };

export const ANIOS_TENDENCIA = 5;

function probabilidad(z: number): number {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * x);
  const cola = (Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.min(1, 2 * cola);
}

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
  return { sentido: !clara ? "estable" : porAnio > 0 ? "sube" : "baja", porAnio, desde: anios[0].anio, hasta: anios[n - 1].anio, p: probabilidad(z), anios: n };
}

export type Lectura = { texto: string; tono: "verde" | "rojo" | "cielo" | "neutro" };

export function leerTendencia(t: Tendencia | null, p: Parametro): Lectura {
  if (!t) return { texto: "Sin serie suficiente", tono: "neutro" };
  if (t.sentido === "estable") return { texto: "Estable", tono: "neutro" };
  if (!p.mejor) return { texto: t.sentido === "sube" ? "Aumenta" : "Disminuye", tono: "cielo" };
  return (t.sentido === "sube") === (p.mejor === "mas") ? { texto: "Mejora", tono: "verde" } : { texto: "Empeora", tono: "rojo" };
}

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

export function mesTipico(meses: Map<number, (number | null)[]>): number[] | null {
  const salida: number[] = [];
  for (let m = 0; m < 12; m++) {
    const xs = [...meses.values()].map((f) => f[m]).filter((v): v is number => v !== null);
    if (xs.length < 2) return null;
    salida.push(media(xs));
  }
  return salida;
}

export function porDiaSemana(dias: Dia[]): number[] | null {
  const grupos: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of dias) grupos[(new Date(d.fecha).getUTCDay() + 6) % 7].push(d.valor);
  return grupos.every((g) => g.length >= 20) ? grupos.map(media) : null;
}

export type Atipico = Dia & { veces: number };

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

export type EfectoLluvia = { conLluvia: number; sinLluvia: number; diasCon: number; diasSin: number; desde: string; hasta: string };

export function efectoLluvia(dias: Dia[], lluvia: Dia[]): EfectoLluvia | null {
  const mm = new Map(lluvia.map((d) => [d.fecha, d.valor]));
  const con: number[] = [];
  const sin: number[] = [];
  const fechas: string[] = [];
  for (const d of dias) {
    const l = mm.get(d.fecha);
    if (l === undefined) continue;
    (l >= 1 ? con : sin).push(d.valor);
    fechas.push(d.fecha);
  }
  return con.length >= 30 && sin.length >= 30 ? { conLluvia: media(con), sinLluvia: media(sin), diasCon: con.length, diasSin: sin.length, desde: fechas[0], hasta: fechas[fechas.length - 1] } : null;
}

export type Excedencias = { anios: { anio: number; dias: number; validos: number }[]; racha: { dias: number; desde: string } | null };

export function excedencias(dias: Dia[], limite: number): Excedencias {
  const anios = new Map<number, { anio: number; dias: number; validos: number }>();
  let racha: Excedencias["racha"] = null;
  let actual = { dias: 0, desde: "", ultima: "" };
  for (const d of dias) {
    const anio = Number(d.fecha.slice(0, 4));
    const a = anios.get(anio) ?? { anio, dias: 0, validos: 0 };
    a.validos++;
    if (d.valor > limite) {
      a.dias++;
      const sigue = actual.ultima !== "" && sumarDias(actual.ultima, 1) === d.fecha;
      actual = { dias: sigue ? actual.dias + 1 : 1, desde: sigue ? actual.desde : d.fecha, ultima: d.fecha };
      if (actual.dias > (racha?.dias ?? 0)) racha = { dias: actual.dias, desde: actual.desde };
    }
    anios.set(anio, a);
  }
  return { anios: [...anios.values()], racha };
}

export type Desviacion = { anio: number; mes: number; valor: number; historico: number; cambio: number };

export const ANIOS_HISTORICO = 3;

export function desviaciones(meses: Map<number, (number | null)[]>, cuantos = 12): Desviacion[] {
  const salida: Desviacion[] = [];
  for (const [anio, valores] of meses) {
    valores.forEach((valor, mes) => {
      if (valor === null) return;
      const otros = [...meses].flatMap(([a, xs]) => (a < anio && xs[mes] !== null ? [xs[mes]] : []));
      if (otros.length < ANIOS_HISTORICO) return;
      const historico = media(otros);
      if (historico > 0) salida.push({ anio, mes, valor, historico, cambio: valor / historico - 1 });
    });
  }
  const orden = (d: Desviacion) => d.anio * 12 + d.mes;
  const ultimo = Math.max(...salida.map(orden));
  return salida.filter((d) => orden(d) > ultimo - cuantos);
}

export type Proporcion = { anio: number; valor: number; n: number };

export function proporcionFina(pm25: Dia[], pm10: Dia[]): Proporcion[] {
  const gruesas = new Map(pm10.map((d) => [d.fecha, d.valor]));
  const anios = new Map<number, { fina: number; total: number; n: number }>();
  for (const d of pm25) {
    const total = gruesas.get(d.fecha);
    if (total === undefined || total <= 0 || d.valor > total) continue;
    const anio = Number(d.fecha.slice(0, 4));
    const a = anios.get(anio) ?? { fina: 0, total: 0, n: 0 };
    anios.set(anio, { fina: a.fina + d.valor, total: a.total + total, n: a.n + 1 });
  }
  return [...anios].filter(([, a]) => a.n >= 90).map(([anio, a]) => ({ anio, valor: (a.fina / a.total) * 100, n: a.n }));
}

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

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });
const porcentaje = (n: number) => `${Math.round(n * 100)} %`;

export type Dato = { etiqueta: string; valor: string };

function extremos(xs: number[], nombres: string[], que: string): Dato[] {
  if (!(1 - Math.min(...xs) / Math.max(...xs) >= 0.05)) return [];
  const dato = (indices: number[], cual: string): Dato[] =>
    indices.length === 0 ? [] : [{ etiqueta: indices.length === 1 ? `${que} más ${cual}` : `${que === "Mes" ? "Meses" : "Días"} más ${cual}s`, valor: enLista(indices.map((i) => nombres[i])) }];
  return [...dato(masAltos(xs), "alto"), ...dato(masBajos(xs), "bajo")];
}

export function resumen(p: Parametro, r: { tendencia: Tendencia | null; mes: number[] | null; semana: number[] | null; lluvia: EfectoLluvia | null }): Dato[] {
  const datos: Dato[] = [];
  const t = r.tendencia;
  if (t) {
    const signo = t.porAnio > 0 ? "+" : "−";
    const unidad = p.codigo === "ICA" ? "puntos" : (p.unidad ?? "");
    datos.push({
      etiqueta: `Tendencia ${t.desde}-${t.hasta}`,
      valor: t.sentido === "estable" ? "Estable" : `${leerTendencia(t, p).texto} (${signo}${numero(Math.abs(t.porAnio))} ${unidad} por año)`,
    });
  }
  if (r.mes) datos.push(...extremos(r.mes, MESES, "Mes"));
  if (r.semana) datos.push(...extremos(r.semana, DIAS_SEMANA, "Día"));
  if (r.lluvia) {
    const cambio = r.lluvia.conLluvia / r.lluvia.sinLluvia - 1;
    if (Math.abs(cambio) >= 0.05) datos.push({ etiqueta: "Variación en días con lluvia", valor: `${cambio < 0 ? "−" : "+"}${porcentaje(Math.abs(cambio))}` });
  }
  return datos;
}

export const CATEGORIAS_AGUA = [
  { nombre: "Pésima", hasta: 20, rango: "0 a 20", fondo: "#c62828", texto: "#ffffff" },
  { nombre: "Inadecuada", hasta: 37, rango: "20 a 37", fondo: "#f57c00", texto: "#000000" },
  { nombre: "Dudosa", hasta: 52, rango: "37 a 52", fondo: "#fdd835", texto: "#000000" },
  { nombre: "Buena", hasta: 79, rango: "52 a 79", fondo: "#43a047", texto: "#000000" },
  { nombre: "Óptima", hasta: Infinity, rango: "79 a 100", fondo: "#1565c0", texto: "#ffffff" },
] as const;

export const categoriaAgua = (ica: number) => CATEGORIAS_AGUA.findIndex((c) => ica < c.hasta);
