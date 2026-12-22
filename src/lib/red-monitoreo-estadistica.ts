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

/** Probabilidad de superar x en una chi cuadrado (serie de la gamma incompleta). */
export function colaChi2(x: number, gl: number): number {
  if (!(x > 0)) return 1;
  const a = gl / 2;
  const y = x / 2;
  if (y > 300) return 0;
  let gamma = gl % 2 ? Math.sqrt(Math.PI) : 1;
  for (let k = gl % 2 ? 0.5 : 1; k <= a; k++) gamma *= k;
  let termino = 1;
  let suma = 1;
  for (let n = 1; termino > suma * 1e-12; n++) {
    termino *= y / (a + n);
    suma += termino;
  }
  return Math.min(1, Math.max(0, 1 - (y ** a * Math.exp(-y) * suma) / gamma));
}

/** Rangos con promedio en los empates, y la suma de t³ − t que corrige las pruebas. */
function rangos(xs: number[]): { r: number[]; empates: number } {
  const orden = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const r = Array<number>(xs.length);
  let empates = 0;
  for (let i = 0; i < orden.length; ) {
    let j = i;
    while (j < orden.length && xs[orden[j]] === xs[orden[i]]) j++;
    for (let k = i; k < j; k++) r[orden[k]] = (i + j + 1) / 2;
    empates += (j - i) ** 3 - (j - i);
    i = j;
  }
  return { r, empates };
}

/** ¿Difieren los grupos? Kruskal-Wallis con corrección por empates; devuelve el valor p. */
export function kruskalWallis(grupos: number[][]): number | null {
  const n = grupos.reduce((s, g) => s + g.length, 0);
  if (grupos.length < 2 || grupos.some((g) => g.length < 3)) return null;
  const { r, empates } = rangos(grupos.flat());
  const correccion = 1 - empates / (n ** 3 - n);
  if (correccion <= 0) return 1;
  let i = 0;
  const suma = grupos.reduce((s, g) => s + g.reduce((t) => t + r[i++], 0) ** 2 / g.length, 0);
  return colaChi2(((12 / (n * (n + 1))) * suma - 3 * (n + 1)) / correccion, grupos.length - 1);
}

/** ¿Difieren las columnas dentro de cada bloque? Friedman con corrección por empates; devuelve el valor p. */
export function friedman(bloques: number[][]): number | null {
  const n = bloques.length;
  const k = bloques[0]?.length ?? 0;
  if (n < 10 || k < 2) return null;
  const sumas = Array<number>(k).fill(0);
  let empates = 0;
  for (const b of bloques) {
    const x = rangos(b);
    empates += x.empates;
    x.r.forEach((v, i) => (sumas[i] += v));
  }
  const correccion = 1 - empates / (n * (k ** 3 - k));
  if (correccion <= 0) return 1;
  return colaChi2(((12 / (n * k * (k + 1))) * sumas.reduce((s, x) => s + x * x, 0) - 3 * n * (k + 1)) / correccion, k - 1);
}

/** ¿Difieren dos grupos? Mann-Whitney con aproximación normal; devuelve el valor p. */
export function mannWhitney(a: number[], b: number[]): number {
  const n = a.length + b.length;
  const { r, empates } = rangos([...a, ...b]);
  const u = r.slice(0, a.length).reduce((s, x) => s + x, 0) - (a.length * (a.length + 1)) / 2;
  const varianza = ((a.length * b.length) / 12) * (n + 1 - empates / (n * (n - 1)));
  const d = u - (a.length * b.length) / 2;
  return varianza > 0 ? probabilidad((d - Math.sign(d) * 0.5) / Math.sqrt(varianza)) : 1;
}

/** Semanas de lunes a domingo con dato en los siete días. */
export function semanasCompletas(dias: Dia[]): number[][] {
  const semanas = new Map<string, number[]>();
  for (const d of dias) {
    const i = (new Date(d.fecha).getUTCDay() + 6) % 7;
    const lunes = sumarDias(d.fecha, -i);
    const s = semanas.get(lunes) ?? [];
    s[i] = d.valor;
    semanas.set(lunes, s);
  }
  return [...semanas.values()].filter((s) => s.length === 7 && Object.keys(s).length === 7);
}

export const GRUPOS_ESTACIONES = ["Bajo", "Medio", "Alto"] as const;
export const MINIMO_AGRUPAR = 6;

/**
 * K-medias de una variable en tres grupos, por la partición que minimiza la suma de cuadrados (se prueban todas).
 * Si los valores difieren en más de 100 veces se agrupa su logaritmo. Devuelve el grupo de cada valor: 0 bajo, 2 alto.
 */
export function agruparNiveles(xs: number[]): number[] | null {
  if (xs.length < MINIMO_AGRUPAR || new Set(xs).size < 3) return null;
  const menor = Math.min(...xs);
  const ys = menor > 0 && Math.max(...xs) / menor > 100 ? xs.map(Math.log) : xs;
  const s = [...ys].sort((a, b) => a - b);
  const suma = [0];
  const cuadrados = [0];
  s.forEach((x, i) => {
    suma.push(suma[i] + x);
    cuadrados.push(cuadrados[i] + x * x);
  });
  const costo = (i: number, j: number) => cuadrados[j] - cuadrados[i] - (suma[j] - suma[i]) ** 2 / (j - i);
  let mejor = { total: Infinity, i: 1, j: 2 };
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i] === s[i - 1]) continue;
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === s[j - 1]) continue;
      const total = costo(0, i) + costo(i, j) + costo(j, s.length);
      if (total < mejor.total) mejor = { total, i, j };
    }
  }
  return ys.map((y) => (y < s[mejor.i] ? 0 : y < s[mejor.j] ? 1 : 2));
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

export type EfectoLluvia = { conLluvia: number; sinLluvia: number; diasCon: number; diasSin: number; desde: string; hasta: string; p: number };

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
  return con.length >= 30 && sin.length >= 30 ? { conLluvia: media(con), sinLluvia: media(sin), diasCon: con.length, diasSin: sin.length, desde: fechas[0], hasta: fechas[fechas.length - 1], p: mannWhitney(con, sin) } : null;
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

export type LluviaMes = { estacionId: string; mes: string; valor: number };
export type LluviaReciente = {
  /** Último mes con dato: lluvia media y cuántas estaciones la midieron. */
  ultimo: { anio: number; mes: number; valor: number; estaciones: number };
  /** Cada mes frente al promedio del mismo mes en años anteriores, con las mismas estaciones en los dos lados. */
  meses: (Desviacion & { estaciones: number })[];
  /** Estaciones con algún mes en la ventana. `valor` es null si no midió el último mes. */
  estaciones: { estacionId: string; valor: number | null; historico: number | null }[];
};

/** Lluvia de los últimos meses de una red en la que las estaciones cambian con los años: por eso se compara cada estación consigo misma. */
export function lluviaReciente(filas: LluviaMes[], desde: string, cuantos = 12): LluviaReciente | null {
  if (filas.length === 0) return null;
  const orden = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1;
  const final = Math.max(...filas.map((f) => orden(f.mes)));
  const inicio = Math.max(final - cuantos + 1, orden(desde.slice(0, 7)));
  if (final < inicio) return null;
  const porEstacion = new Map<string, Map<number, number>>();
  for (const f of filas) porEstacion.set(f.estacionId, (porEstacion.get(f.estacionId) ?? new Map()).set(orden(f.mes), f.valor));
  const historico = (valores: Map<number, number>, m: number) => {
    const previos = [...valores].flatMap(([k, v]) => (k < m && k % 12 === m % 12 ? [v] : []));
    return previos.length >= ANIOS_HISTORICO ? media(previos) : null;
  };
  const meses: LluviaReciente["meses"] = [];
  for (let m = inicio; m <= final; m++) {
    const pares = [...porEstacion.values()].flatMap((v) => {
      const [actual, previo] = [v.get(m), historico(v, m)];
      return actual === undefined || previo === null ? [] : [{ actual, previo }];
    });
    if (pares.length === 0) continue;
    const [valor, h] = [media(pares.map((p) => p.actual)), media(pares.map((p) => p.previo))];
    if (h > 0) meses.push({ anio: Math.floor(m / 12), mes: m % 12, valor, historico: h, cambio: valor / h - 1, estaciones: pares.length });
  }
  const delUltimo = [...porEstacion.values()].flatMap((v) => v.get(final) ?? []);
  return {
    ultimo: { anio: Math.floor(final / 12), mes: final % 12, valor: media(delUltimo), estaciones: delUltimo.length },
    meses,
    estaciones: [...porEstacion]
      .filter(([, v]) => [...v.keys()].some((m) => m >= inicio))
      .map(([estacionId, v]) => ({ estacionId, valor: v.get(final) ?? null, historico: historico(v, final) }))
      .sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1)),
  };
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

/** Con menos decimales cuanto mayor es la cifra; los índices de 0 a 1 necesitan dos y sus cambios anuales, tres. */
export const numero = (n: number) => {
  const x = Math.abs(n);
  return n.toLocaleString("es-CO", x >= 0.1 && x < 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: x >= 100 ? 0 : x >= 1 ? 1 : 3 });
};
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
    const unidad = p.unidad ?? "";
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

/** Categorías, rangos y colores del ICA del IDEAM. */
export const CATEGORIAS_AGUA = [
  { nombre: "Muy mala", max: 0.25, rango: "0 a 0,25", fondo: "#cc0000", texto: "#ffffff", lectura: "Deterioro severo de la calidad del agua" },
  { nombre: "Mala", max: 0.5, rango: "0,26 a 0,50", fondo: "#ff9900", texto: "#000000", lectura: "Afectación significativa por descargas o presión" },
  { nombre: "Regular", max: 0.7, rango: "0,51 a 0,70", fondo: "#ffff00", texto: "#000000", lectura: "Presiones moderadas sobre la calidad" },
  { nombre: "Aceptable", max: 0.9, rango: "0,71 a 0,90", fondo: "#249406", texto: "#ffffff", lectura: "Alteraciones leves; manejo controlado" },
  { nombre: "Buena", max: 1, rango: "0,91 a 1,00", fondo: "#0f45f1", texto: "#ffffff", lectura: "Condiciones favorables del recurso" },
] as const;

/** Los rangos tienen dos decimales: el índice se redondea antes de ubicarlo. */
export function categoriaAgua(ica7: number): number {
  const v = Math.round(ica7 * 100) / 100;
  return CATEGORIAS_AGUA.findIndex((c) => v <= c.max);
}

export const textoIca7 = (ica7: number) => ica7.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
