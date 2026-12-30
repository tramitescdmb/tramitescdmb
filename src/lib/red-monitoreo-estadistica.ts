import { FRACCION_MES, sumarDias, type Parametro } from "@/lib/red-monitoreo";

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
/** «lunes», «sábados»: el día en plural, para hablar de su promedio. */
export const losDias = (i: number) => (i < 5 ? DIAS_SEMANA[i] : `${DIAS_SEMANA[i]}s`);

export type Dia = { fecha: string; valor: number };
export type Anual = { anio: number; valor: number; n: number };

export const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function mediana(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const diasDelAnio = (anio: number) => (Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1)) / 86_400_000;
const diasDelMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

export function resumirAnio(anio: number, promedio: number, medianaAnio: number, n: number, p: Parametro, continua: boolean): Anual | null {
  if (!continua) return { anio, valor: medianaAnio, n };
  const total = diasDelAnio(anio);
  if (n < total * FRACCION_MES) return null;
  return { anio, valor: p.acumulado ? promedio * total : promedio, n };
}

/** `s`, `varianza` y `z` son los de la prueba; `pares`, las comparaciones entre años; `entre`, el intervalo de confianza del 95 % de la pendiente. */
export type Tendencia = { sentido: "sube" | "baja" | "estable"; porAnio: number; entre: [number, number]; desde: number; hasta: number; p: number; anios: number; s: number; varianza: number; z: number; pares: number };

export const ANIOS_TENDENCIA = 5;

/** Probabilidad de alejarse de cero z desviaciones o más, en cualquier sentido, en una normal. */
export function probabilidad(z: number): number {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * x);
  const cola = (Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.min(1, 2 * cola);
}

/** Prueba de Mann-Kendall y pendiente de Sen sobre los valores de cada año. */
export const tendencia = (anios: Anual[]): Tendencia | null => tendenciaRegional([anios]);

/**
 * Tendencia común a varias estaciones: prueba regional de Kendall. Cada estación se compara solo consigo misma, de modo
 * que una estación nueva o retirada no se confunde con un cambio de nivel. La varianza incluye la covarianza entre
 * estaciones (Dietz y Killeen; Hirsch y Slack), porque suben y bajan juntas. Con una sola estación es Mann-Kendall.
 */
export function tendenciaRegional(estaciones: Anual[][]): Tendencia | null {
  const series = estaciones.filter((xs) => xs.length >= ANIOS_TENDENCIA);
  if (series.length === 0) return null;
  const anios = [...new Set(series.flatMap((xs) => xs.map((a) => a.anio)))].sort((a, b) => a - b);
  const n = anios.length;
  const pendientes: number[] = [];
  let s = 0;
  let varianza = 0;
  const tablas = series.map((xs) => {
    const signos = new Int8Array(n * n);
    const rangoMedio = Array<number>(n).fill((xs.length + 1) / 2);
    const lugar = xs.map((a) => anios.indexOf(a.anio));
    for (let i = 0; i < xs.length; i++) {
      for (let j = i + 1; j < xs.length; j++) {
        const signo = Math.sign(xs[j].valor - xs[i].valor);
        s += signo;
        signos[lugar[i] * n + lugar[j]] = signo;
        rangoMedio[lugar[j]] += signo / 2;
        rangoMedio[lugar[i]] -= signo / 2;
        pendientes.push((xs[j].valor - xs[i].valor) / (xs[j].anio - xs[i].anio));
      }
    }
    const empates = new Map<number, number>();
    for (const a of xs) empates.set(a.valor, (empates.get(a.valor) ?? 0) + 1);
    const ajuste = [...empates.values()].reduce((t, k) => t + k * (k - 1) * (2 * k + 5), 0);
    varianza += (xs.length * (xs.length - 1) * (2 * xs.length + 5) - ajuste) / 18;
    return { signos, rangos: rangoMedio, n: xs.length };
  });
  for (let g = 0; g < tablas.length; g++) {
    for (let h = g + 1; h < tablas.length; h++) {
      const [a, b] = [tablas[g], tablas[h]];
      let k = 0;
      for (let i = 0; i < a.signos.length; i++) k += a.signos[i] * b.signos[i];
      const cruzados = a.rangos.reduce((t, r, i) => t + r * b.rangos[i], 0);
      varianza += (2 * (k + 4 * cruzados - n * (a.n + 1) * (b.n + 1))) / 3;
    }
  }
  const z = varianza > 0 ? (s - Math.sign(s)) / Math.sqrt(varianza) : 0;
  const porAnio = mediana(pendientes);
  const orden = [...pendientes].sort((a, b) => a - b);
  const margen = 1.96 * Math.sqrt(varianza);
  const lugar = (k: number) => orden[Math.min(orden.length - 1, Math.max(0, Math.round(k)))];
  const entre: [number, number] = [lugar((orden.length - margen) / 2 - 1), lugar((orden.length + margen) / 2)];
  const clara = Math.abs(z) >= 1.96 && Math.sign(porAnio) === Math.sign(s) && porAnio !== 0;
  return { sentido: !clara ? "estable" : porAnio > 0 ? "sube" : "baja", porAnio, entre, desde: anios[0], hasta: anios[n - 1], p: probabilidad(z), anios: n, s, varianza, z, pares: pendientes.length };
}

export type Lectura = { texto: string; tono: "verde" | "rojo" | "cielo" | "neutro" };

export function leerTendencia(t: Tendencia | null, p: Parametro): Lectura {
  if (!t) return { texto: "Sin serie suficiente", tono: "neutro" };
  if (t.sentido === "estable") return { texto: "Sin tendencia demostrada", tono: "neutro" };
  if (!p.mejor) return { texto: t.sentido === "sube" ? "Aumenta" : "Disminuye", tono: "cielo" };
  return (t.sentido === "sube") === (p.mejor === "mas") ? { texto: "Mejora", tono: "verde" } : { texto: "Empeora", tono: "rojo" };
}

export type MesesPorAnio = Map<number, (number | null)[]>;

export function porMesYAnio(dias: Dia[], p: Parametro): MesesPorAnio {
  const grupos = new Map<string, number[]>();
  for (const d of dias) {
    const k = d.fecha.slice(0, 7);
    const g = grupos.get(k);
    if (g) g.push(d.valor);
    else grupos.set(k, [d.valor]);
  }
  return tablaDeMeses([...grupos].map(([mes, xs]) => ({ mes, promedio: media(xs), n: xs.length })), p);
}

/** `mes` es AAAA-MM. Un mes cuenta con dato en el 75 % de sus días; el acumulado se lleva al mes completo. */
export function tablaDeMeses(filas: { mes: string; promedio: number; n: number }[], p: Parametro): MesesPorAnio {
  const salida: MesesPorAnio = new Map();
  for (const f of filas) {
    const anio = Number(f.mes.slice(0, 4));
    const mes = Number(f.mes.slice(5));
    const total = diasDelMes(anio, mes);
    if (f.n < total * FRACCION_MES) continue;
    if (!salida.has(anio)) salida.set(anio, Array<number | null>(12).fill(null));
    salida.get(anio)![mes - 1] = p.acumulado ? f.promedio * total : f.promedio;
  }
  return new Map([...salida].sort((a, b) => a[0] - b[0]));
}

/** Promedio entre estaciones de cada mes y año. */
export function promediarMeses(tablas: MesesPorAnio[]): MesesPorAnio {
  const anios = [...new Set(tablas.flatMap((t) => [...t.keys()]))].sort((a, b) => a - b);
  return new Map(
    anios.map((anio) => [
      anio,
      MESES.map((_, mes) => {
        const xs = tablas.flatMap((t) => t.get(anio)?.[mes] ?? []);
        return xs.length ? media(xs) : null;
      }),
    ]),
  );
}

export function mesTipico(meses: MesesPorAnio): number[] | null {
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
export function rangos(xs: number[]): { r: number[]; empates: number } {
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

/** `valor` es el estadístico de la prueba y `n` los datos (Kruskal-Wallis) o los bloques (Friedman) que usó. */
export type Prueba = { p: number; valor: number; n: number };

/** ¿Difieren los grupos? Kruskal-Wallis con corrección por empates. */
export function kruskalWallis(grupos: number[][]): Prueba | null {
  const n = grupos.reduce((s, g) => s + g.length, 0);
  if (grupos.length < 2 || grupos.some((g) => g.length < 3)) return null;
  const { r, empates } = rangos(grupos.flat());
  const correccion = 1 - empates / (n ** 3 - n);
  if (correccion <= 0) return { p: 1, valor: 0, n };
  let i = 0;
  const suma = grupos.reduce((s, g) => s + g.reduce((t) => t + r[i++], 0) ** 2 / g.length, 0);
  const valor = ((12 / (n * (n + 1))) * suma - 3 * (n + 1)) / correccion;
  return { p: colaChi2(valor, grupos.length - 1), valor, n };
}

/** ¿Difieren las columnas dentro de cada bloque? Friedman con corrección por empates. */
export function friedman(bloques: number[][]): Prueba | null {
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
  if (correccion <= 0) return { p: 1, valor: 0, n };
  const valor = ((12 / (n * k * (k + 1))) * sumas.reduce((s, x) => s + x * x, 0) - 3 * n * (k + 1)) / correccion;
  return { p: colaChi2(valor, k - 1), valor, n };
}

/**
 * En cuántos años el mes `mes` quedó entre los tres más altos de ese año. Cuentan los años con ese mes y diez
 * meses o más. Con tres años o más y tres de cada cuatro, se dice que el ciclo se repite.
 */
export function mesAltoPorAnio(filas: { valores: (number | null)[] }[], mes: number): { veces: number; de: number; repite: boolean } {
  const anios = filas.filter((f) => f.valores[mes] !== null && f.valores.filter((v) => v !== null).length >= 10);
  const veces = anios.filter((f) => f.valores.filter((v) => v !== null && v > f.valores[mes]!).length < 3).length;
  return { veces, de: anios.length, repite: anios.length >= 3 && veces >= anios.length * 0.75 };
}

/** Parecido de cada día con el anterior: correlación entre días consecutivos. */
function persistenciaDiaria(fechas: string[], xs: number[]): number {
  const pares = fechas.flatMap((f, i) => (i && Date.parse(f) - Date.parse(fechas[i - 1]) === 86_400_000 ? [[xs[i - 1], xs[i]]] : []));
  if (pares.length < 30) return 0;
  const [ma, mb] = [media(pares.map((p) => p[0])), media(pares.map((p) => p[1]))];
  const suma = (g: (a: number, b: number) => number) => pares.reduce((s, [a, b]) => s + g(a - ma, b - mb), 0);
  const base = Math.sqrt(suma((a) => a * a) * suma((_, b) => b * b));
  return base > 0 ? suma((a, b) => a * b) / base : 0;
}

/** ¿Difieren dos grupos? Mann-Whitney con aproximación normal. */
export function mannWhitney(a: number[], b: number[]): { p: number; u: number; z: number } {
  const n = a.length + b.length;
  const { r, empates } = rangos([...a, ...b]);
  const u = r.slice(0, a.length).reduce((s, x) => s + x, 0) - (a.length * (a.length + 1)) / 2;
  const varianza = ((a.length * b.length) / 12) * (n + 1 - empates / (n * (n - 1)));
  const d = u - (a.length * b.length) / 2;
  const z = varianza > 0 ? (d - Math.sign(d) * 0.5) / Math.sqrt(varianza) : 0;
  return { p: probabilidad(z), u, z };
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

/** `z` es el puntaje z modificado frente a la mediana `mediana` y la desviación absoluta mediana `mad`. */
export type Atipico = Dia & { veces: number; z: number; mediana: number; mad: number };

export const Z_ATIPICO = 3.5;

/** Registros de un mismo mes calendario que hacen falta para compararlos entre sí. */
const MINIMO_MES_ATIPICO = 30;

/**
 * El puntaje z modificado de cada registro, del más alejado de la mediana al más cercano. Una concentración no se reparte igual hacia
 * arriba que hacia abajo: `logaritmo` compara su logaritmo, para no señalar como raros los días altos normales. `porMes` compara cada
 * registro con los de su mismo mes calendario, para no señalar los de la temporada alta.
 */
export function puntajesZ<T extends Dia>(dias: T[], { logaritmo = false, porMes = false }: { logaritmo?: boolean; porMes?: boolean } = {}): (T & Atipico)[] {
  if (porMes) {
    const meses = [...Map.groupBy(dias, (d) => d.fecha.slice(5, 7)).values()];
    if (meses.every((xs) => xs.length >= MINIMO_MES_ATIPICO)) return meses.flatMap((xs) => puntajesZ(xs, { logaritmo })).sort((a, b) => b.z - a.z);
  }
  const utiles = logaritmo ? dias.filter((d) => d.valor > 0) : dias;
  if (utiles.length < 10) return [];
  const escala = (x: number) => (logaritmo ? Math.log(x) : x);
  const xs = utiles.map((d) => d.valor);
  const med = mediana(xs);
  const centro = mediana(xs.map(escala));
  const dispersion = mediana(xs.map((x) => Math.abs(escala(x) - centro)));
  if (dispersion === 0 || med <= 0) return [];
  const mad = mediana(xs.map((x) => Math.abs(x - med)));
  return utiles.map((d) => ({ ...d, veces: d.valor / med, z: (0.6745 * Math.abs(escala(d.valor) - centro)) / dispersion, mediana: med, mad })).sort((a, b) => b.z - a.z);
}

export const atipicos = <T extends Dia>(dias: T[]): (T & Atipico)[] => puntajesZ(dias).filter((d) => d.z >= Z_ATIPICO);

/** `superioridad` es la probabilidad de que un día con lluvia tenga un valor mayor que uno sin lluvia. */
export type EfectoLluvia = { conLluvia: number; sinLluvia: number; diasCon: number; diasSin: number; desde: string; hasta: string; p: number; u: number; z: number; superioridad: number };

export function efectoLluvia(dias: Dia[], lluvia: Dia[]): EfectoLluvia | null {
  const mm = new Map(lluvia.map((d) => [d.fecha, d.valor]));
  const con: number[] = [];
  const sin: number[] = [];
  const fechas: string[] = [];
  const valores: number[] = [];
  const conLluvia: number[] = [];
  for (const d of dias) {
    const l = mm.get(d.fecha);
    if (l === undefined) continue;
    (l >= 1 ? con : sin).push(d.valor);
    fechas.push(d.fecha);
    valores.push(d.valor);
    conLluvia.push(l >= 1 ? 1 : 0);
  }
  if (con.length < 30 || sin.length < 30) return null;
  const libre = mannWhitney(con, sin);
  // Los días seguidos no son independientes: se descuenta la persistencia (Bartlett), como en las asociaciones.
  // En la concentración se mide sobre lo que queda al quitar el promedio de su grupo, para no confundirla con la diferencia que se prueba.
  const [mediaCon, mediaSin] = [media(con), media(sin)];
  const resto = valores.map((v, i) => v - (conLluvia[i] ? mediaCon : mediaSin));
  const k = Math.max(0, persistenciaDiaria(fechas, resto) * persistenciaDiaria(fechas, conLluvia));
  const z = libre.z * Math.sqrt((1 - k) / (1 + k));
  const prueba = { u: libre.u, z, p: probabilidad(z) };
  return { conLluvia: media(con), sinLluvia: media(sin), diasCon: con.length, diasSin: sin.length, desde: fechas[0], hasta: fechas[fechas.length - 1], ...prueba, superioridad: prueba.u / (con.length * sin.length) };
}

/** `porMes` son los días sobre el límite de cada mes del año; `repite`, cuántas veces a un día sobre el límite le siguió otro, entre los que tienen dato al día siguiente. */
export type Excedencias = { anios: { anio: number; dias: number; validos: number }[]; racha: { dias: number; desde: string } | null; porMes: number[]; repite: { dias: number; de: number } };

export function excedencias(dias: Dia[], limite: number): Excedencias {
  const anios = new Map<number, { anio: number; dias: number; validos: number }>();
  let racha: Excedencias["racha"] = null;
  let actual = { dias: 0, desde: "", ultima: "" };
  const porMes = MESES.map(() => 0);
  const repite = { dias: 0, de: 0 };
  for (const d of dias) {
    const anio = Number(d.fecha.slice(0, 4));
    const a = anios.get(anio) ?? { anio, dias: 0, validos: 0 };
    a.validos++;
    const sigue = actual.ultima !== "" && sumarDias(actual.ultima, 1) === d.fecha;
    if (sigue) repite.de++;
    if (d.valor > limite) {
      a.dias++;
      porMes[Number(d.fecha.slice(5, 7)) - 1]++;
      if (sigue) repite.dias++;
      actual = { dias: sigue ? actual.dias + 1 : 1, desde: sigue ? actual.desde : d.fecha, ultima: d.fecha };
      if (actual.dias > (racha?.dias ?? 0)) racha = { dias: actual.dias, desde: actual.desde };
    }
    anios.set(anio, a);
  }
  return { anios: [...anios.values()], racha, porMes, repite };
}

export type Desviacion = { anio: number; mes: number; valor: number; historico: number; cambio: number };

export const ANIOS_HISTORICO = 3;

export function desviaciones(meses: MesesPorAnio, cuantos = 12): Desviacion[] {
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

/** Desviación de cada mes con las mismas estaciones en los dos lados de la comparación. */
export function desviacionesConjuntas(tablas: MesesPorAnio[], cuantos = 12): Desviacion[] {
  const grupos = new Map<number, Desviacion[]>();
  for (const d of tablas.flatMap((t) => desviaciones(t, Infinity))) {
    const k = d.anio * 12 + d.mes;
    const g = grupos.get(k);
    if (g) g.push(d);
    else grupos.set(k, [d]);
  }
  const ultimo = Math.max(...grupos.keys());
  return [...grupos]
    .filter(([k]) => k > ultimo - cuantos)
    .sort((a, b) => a[0] - b[0])
    .map(([, ds]) => {
      const [valor, historico] = [media(ds.map((d) => d.valor)), media(ds.map((d) => d.historico))];
      return { anio: ds[0].anio, mes: ds[0].mes, valor, historico, cambio: valor / historico - 1 };
    });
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

/** `fina` y `total` son los promedios de PM2.5 y PM10 en los días comparados. */
export type Proporcion = { anio: number; valor: number; n: number; fina: number; total: number; /** Sumas de cada mes calendario. */ meses: { fina: number; total: number; n: number }[] };

export function proporcionFina(pm25: Dia[], pm10: Dia[]): Proporcion[] {
  const gruesas = new Map(pm10.map((d) => [d.fecha, d.valor]));
  const anios = new Map<number, { fina: number; total: number; n: number; meses: Proporcion["meses"] }>();
  for (const d of pm25) {
    const total = gruesas.get(d.fecha);
    if (total === undefined || total <= 0 || d.valor > total) continue;
    const anio = Number(d.fecha.slice(0, 4));
    const a = anios.get(anio) ?? { fina: 0, total: 0, n: 0, meses: MESES.map(() => ({ fina: 0, total: 0, n: 0 })) };
    const mes = a.meses[Number(d.fecha.slice(5, 7)) - 1];
    mes.fina += d.valor;
    mes.total += total;
    mes.n++;
    anios.set(anio, { fina: a.fina + d.valor, total: a.total + total, n: a.n + 1, meses: a.meses });
  }
  return [...anios].filter(([, a]) => a.n >= 90).map(([anio, a]) => ({ anio, valor: (a.fina / a.total) * 100, n: a.n, fina: a.fina / a.n, total: a.total / a.n, meses: a.meses }));
}

/** Días comunes que necesita un mes para entrar en la comparación entre años. */
const DIAS_MES_PROPORCION = 20;
/** La proporción de cada año solo con los meses que tienen datos en el primero y en el último: así no se comparan temporadas distintas. */
export function proporcionMismosMeses(filas: Proporcion[]): { meses: number[]; anios: { anio: number; valor: number }[] } | null {
  if (filas.length < 2) return null;
  const tiene = (f: Proporcion, m: number) => f.meses[m].n >= DIAS_MES_PROPORCION;
  const meses = MESES.flatMap((_, m) => (tiene(filas[0], m) && tiene(filas[filas.length - 1], m) ? [m] : []));
  if (!meses.length) return null;
  const anios = filas.filter((f) => meses.every((m) => tiene(f, m))).map((f) => ({ anio: f.anio, valor: (100 * meses.reduce((s, m) => s + f.meses[m].fina, 0)) / meses.reduce((s, m) => s + f.meses[m].total, 0) }));
  return { meses, anios };
}

/** Puntos de diferencia, y años de la serie, desde los que se habla de un cambio en la composición. */
export const PUNTOS_COMPOSICION = 5;
export const ANIOS_COMPOSICION = 5;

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
      valor: t.sentido === "estable" ? "Sin tendencia demostrada" : `${leerTendencia(t, p).texto} (${signo}${numero(Math.abs(t.porAnio))} ${unidad} por año)`,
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
