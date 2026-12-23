import { diasEntre, FRACCION_MES, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import { pearson } from "@/lib/red-monitoreo-asociacion";
import { media, mediana, MESES, probabilidad, rangos } from "@/lib/red-monitoreo-estadistica";
import { lista } from "@/lib/red-monitoreo-formato";

/** Constructor de informes: qué gráfica admite cada dato, si dos parámetros se pueden cruzar y cómo se emparejan. Sin acceso a la base. */

export const AGRUPACIONES = { dia: "Día", mes: "Mes", anio: "Año" } as const;
export type Agrupacion = keyof typeof AGRUPACIONES;
export const CALCULOS = ["usual", "maximo", "minimo"] as const;
export type Calculo = (typeof CALCULOS)[number];

/** Por día solo se consultan periodos cortos: una red entera tiene cientos de miles de datos. */
export const MAX_DIAS_POR_DIA = 731;
export const MAX_LINEAS = 6;
export const MAX_COLUMNAS = 60;
export const MAX_INFORMES = 100;
export const MAX_NOMBRE = 120;
export const MAX_CONSULTA = 100_000;

export const nombreCalculo = (c: Calculo, p: Pick<Parametro, "acumulado">) => (c === "maximo" ? "Valor más alto" : c === "minimo" ? "Valor más bajo" : p.acumulado ? "Total" : "Promedio");

export function agrupacionValida(pedida: string | undefined, rango: Rango, continua: boolean): Agrupacion {
  const dias = diasEntre(rango.desde, rango.hasta);
  if (pedida && Object.hasOwn(AGRUPACIONES, pedida) && (pedida !== "dia" || dias <= MAX_DIAS_POR_DIA)) return pedida as Agrupacion;
  if (continua && dias <= 92) return "dia";
  return dias <= 3660 ? "mes" : "anio";
}

/** Clave de cada grupo: «2025-03-14», «2025-03» o «2025». */
export type Valor = { estacionId: string; clave: string; valor: number };
export type Resumen = { estacionId: string; clave: string; promedio: number; suma: number; maximo: number; minimo: number; n: number };

const mesDe = (c: string) => MESES[Number(c.slice(5, 7)) - 1].slice(0, 3);
/** «14 mar 2025», «mar 2025» o «2025». */
export const claveTexto = (c: string) => (c.length === 4 ? c : c.length === 7 ? `${mesDe(c)} ${c.slice(0, 4)}` : `${Number(c.slice(8))} ${mesDe(c)} ${c.slice(0, 4)}`);

const diasDe = (clave: string) => (clave.length === 10 ? 1 : clave.length === 7 ? new Date(Date.UTC(Number(clave.slice(0, 4)), Number(clave.slice(5)), 0)).getUTCDate() : (Date.UTC(Number(clave) + 1, 0, 1) - Date.UTC(Number(clave), 0, 1)) / 86_400_000);

/** Un mes o un año de una medición diaria entra con el 75 % de sus días o más; los muestreos entran siempre. */
export function resumir(filas: Resumen[], p: Pick<Parametro, "acumulado">, continua: boolean, calculo: Calculo): Valor[] {
  return filas.flatMap((f) => {
    const dias = diasDe(f.clave);
    if (continua && f.n < dias * FRACCION_MES) return [];
    // El total de un año se lleva a los días del año, igual que en las demás pantallas del módulo.
    const usual = !p.acumulado ? f.promedio : f.clave.length === 4 ? f.promedio * dias : f.suma;
    return [{ estacionId: f.estacionId, clave: f.clave, valor: calculo === "maximo" ? f.maximo : calculo === "minimo" ? f.minimo : usual }];
  });
}

const reunir = (xs: number[], c: Calculo) => (c === "maximo" ? xs.reduce((a, b) => Math.max(a, b)) : c === "minimo" ? xs.reduce((a, b) => Math.min(a, b)) : media(xs));

export type PuntoSerie = { clave: string; valor: number };

/** Un valor por grupo con todas las estaciones: el promedio de ellas, o el más alto o más bajo si eso se pidió. */
export function enConjunto(valores: Valor[], calculo: Calculo): PuntoSerie[] {
  return [...Map.groupBy(valores, (v) => v.clave)].map(([clave, vs]) => ({ clave, valor: reunir(vs.map((v) => v.valor), calculo) })).sort((a, b) => a.clave.localeCompare(b.clave));
}

/** Un valor por estación: el de sus grupos, reunidos. */
export function porEstacion(valores: Valor[], calculo: Calculo): { estacionId: string; valor: number; grupos: number }[] {
  return [...Map.groupBy(valores, (v) => v.estacionId)].map(([estacionId, vs]) => ({ estacionId, valor: reunir(vs.map((v) => v.valor), calculo), grupos: vs.length })).sort((a, b) => b.valor - a.valor);
}

// ── Tipos de gráfica ────────────────────────────────────────────────────────

export const GRAFICAS = {
  lineas: "Líneas",
  columnas: "Columnas",
  estaciones: "Comparar estaciones",
  calor: "Meses por año",
  torta: "Torta por categoría",
  dispersion: "Dispersión",
  tabla: "Tabla",
} as const;
export type TipoGrafica = keyof typeof GRAFICAS;
export type OpcionGrafica = { tipo: TipoGrafica; motivo: string | null };

/** Todas las gráficas, con el motivo de las que no sirven para lo elegido. */
export function graficasPara(q: { cruce: boolean; continua: boolean; categorias: boolean; estaciones: number; agrupar: Agrupacion; rango: Rango }): OpcionGrafica[] {
  const dias = diasEntre(q.rango.desde, q.rango.hasta);
  const grupos = q.agrupar === "dia" ? dias : q.agrupar === "mes" ? dias / 30.4 : dias / 365;
  const soloUno = q.cruce ? "Es para un solo parámetro: quite el cruce." : null;
  const motivos: Record<TipoGrafica, string | null> = {
    lineas: null,
    columnas: soloUno ?? (grupos > MAX_COLUMNAS ? `Son más de ${MAX_COLUMNAS} columnas: agrupe por ${q.agrupar === "dia" ? "mes" : "año"} o acorte el periodo.` : null),
    estaciones: soloUno ?? (q.estaciones < 2 ? "Necesita dos estaciones o más." : null),
    calor: soloUno ?? (!q.continua ? "Necesita un parámetro que se mida todos los días." : dias < 365 ? "Necesita un año o más." : null),
    torta: soloUno ?? (q.categorias ? null : "Necesita un parámetro con categorías oficiales, como PM2.5 o ICA7."),
    dispersion: q.cruce ? null : "Necesita dos parámetros: agregue un cruce.",
    tabla: null,
  };
  return (Object.keys(GRAFICAS) as TipoGrafica[]).map((tipo) => ({ tipo, motivo: motivos[tipo] }));
}

// ── Cruces ──────────────────────────────────────────────────────────────────

export type EstacionCruce = { id: string; nombre: string; municipio: string | null };
export type LadoCruce = { red: Red; parametro: string; nombre: string; estaciones: EstacionCruce[] };
/** Un sitio común: la misma estación o el mismo municipio, con las estaciones de cada lado. */
export type Sitio = { nombre: string; a: string[]; b: string[] };
export type Cruce = { nivel: "si" | "ajuste"; sitios: Sitio[] } | { nivel: "no"; motivo: string };

/** Las automáticas del aire están también en Hidrometeorología, con una «A» delante del código. */
export const sitioDe = (id: string) => id.replace(/^RHC:A/, "AIRE:");
const MISMA_VARIABLE: Record<string, string> = { PRECIPITACION: "PRECIP", TEMPERATURA: "TEMP", HUMEDAD: "HUMR" };
const variable = (codigo: string) => MISMA_VARIABLE[codigo] ?? codigo;

/**
 * `periodos` da el primer y el último día con dato de cada estación en el periodo elegido, por `estación|parámetro`.
 * Si dos series se pisan en fechas no garantiza que compartan días: eso lo confirma `emparejar`.
 */
export function evaluarCruce(a: LadoCruce, b: LadoCruce, periodos: Map<string, Rango>): Cruce {
  if (variable(a.parametro) === variable(b.parametro)) return { nivel: "no", motivo: "Es la misma variable. Para comparar estaciones, quite el cruce y elija «Una por estación» o «Comparar estaciones»." };
  if (a.estaciones.length === 0 || b.estaciones.length === 0) return { nivel: "no", motivo: `${(a.estaciones.length === 0 ? a : b).nombre} no tiene datos en el periodo elegido.` };
  const rango = (l: LadoCruce, id: string) => periodos.get(`${id}|${l.parametro}`)!;
  const coinciden = (x: Rango, y: Rango) => x.desde <= y.hasta && y.desde <= x.hasta;
  const total = (l: LadoCruce) => l.estaciones.map((e) => rango(l, e.id)).reduce((m, r) => ({ desde: r.desde < m.desde ? r.desde : m.desde, hasta: r.hasta > m.hasta ? r.hasta : m.hasta }));
  const [ta, tb] = [total(a), total(b)];
  if (!coinciden(ta, tb)) return { nivel: "no", motivo: `No coinciden en el tiempo: ${a.nombre} tiene datos de ${anios(ta)} y ${b.nombre}, de ${anios(tb)}.` };

  const deB = new Map(b.estaciones.map((e) => [sitioDe(e.id), e]));
  const comunes = a.estaciones.flatMap((e): Sitio[] => {
    const otra = deB.get(sitioDe(e.id));
    return otra && coinciden(rango(a, e.id), rango(b, otra.id)) ? [{ nombre: e.nombre, a: [e.id], b: [otra.id] }] : [];
  });
  if (comunes.length) return { nivel: "si", sitios: comunes };

  const porMunicipio = (l: LadoCruce) => Map.groupBy(l.estaciones.filter((e) => e.municipio), (e) => e.municipio!);
  const [ma, mb] = [porMunicipio(a), porMunicipio(b)];
  const municipios = [...ma].flatMap(([nombre, ea]): Sitio[] => {
    const eb = mb.get(nombre) ?? [];
    return ea.some((x) => eb.some((y) => coinciden(rango(a, x.id), rango(b, y.id)))) ? [{ nombre, a: ea.map((e) => e.id), b: eb.map((e) => e.id) }] : [];
  });
  if (municipios.length) return { nivel: "ajuste", sitios: municipios.sort((x, y) => x.nombre.localeCompare(y.nombre, "es")) };
  return { nivel: "no", motivo: `Se midieron en lugares distintos: no comparten estación, ni municipio en las mismas fechas. ${a.nombre}: ${lugares(ma)}. ${b.nombre}: ${lugares(mb)}.` };
}

const anios = (r: Rango) => (r.desde.slice(0, 4) === r.hasta.slice(0, 4) ? r.desde.slice(0, 4) : `${r.desde.slice(0, 4)} a ${r.hasta.slice(0, 4)}`);
const lugares = (m: Map<string, unknown>) => (m.size ? lista([...m.keys()].sort((x, y) => x.localeCompare(y, "es"))) : "sin municipio registrado");

export type Par = { sitio: string; clave: string; x: number; y: number };

/** Empareja los dos parámetros en cada sitio y en cada grupo de tiempo. Si un lado tiene varias estaciones, entra su promedio. */
export function emparejar(sitios: Sitio[], a: Valor[], b: Valor[], calculo: Calculo): Par[] {
  const [va, vb] = [a, b].map((vs) => Map.groupBy(vs, (v) => v.estacionId));
  return sitios.flatMap((s) => {
    const [xs, ys] = [enConjunto(s.a.flatMap((id) => va.get(id) ?? []), calculo), enConjunto(s.b.flatMap((id) => vb.get(id) ?? []), calculo)];
    const deY = new Map(ys.map((p) => [p.clave, p.valor]));
    return xs.flatMap((p) => (deY.has(p.clave) ? [{ sitio: s.nombre, clave: p.clave, x: p.valor, y: deY.get(p.clave)! }] : []));
  });
}

/** Con menos coincidencias, la gráfica no dice nada. */
export const MINIMO_PARES = { dia: 30, mes: 12, anio: 8 } as const;
export const minimoPares = (agrupar: Agrupacion, continua: boolean) => (continua ? MINIMO_PARES[agrupar] : 8);

const siguiente = (a: string, b: string) => {
  if (a.length === 10) return Date.parse(b) - Date.parse(a) === 86_400_000;
  const orden = (c: string) => (c.length === 4 ? Number(c) : Number(c.slice(0, 4)) * 12 + Number(c.slice(5)));
  return orden(b) - orden(a) === 1;
};

export type Relacion = { rho: number; pares: number; efectivos: number; sitios: number; sinTemporada: boolean; clara: boolean };

/**
 * Correlación de Spearman dentro de cada sitio, reunida con la transformación de Fisher. En mediciones continuas se resta
 * el promedio de la temporada (el del mes en las series diarias, el del mes del calendario en las mensuales) y se descuenta
 * la persistencia. La prueba usa los datos de un sitio típico, porque los sitios cercanos no son independientes.
 */
export function relacion(pares: Par[], agrupar: Agrupacion, continua: boolean): Relacion | null {
  const grupos = [...Map.groupBy(pares, (p) => p.sitio).values()].filter((g) => g.length >= 8);
  // Cada mes del calendario debe repetirse para tener un promedio que restar.
  const sinTemporada = continua && (agrupar === "dia" || (agrupar === "mes" && grupos.every((g) => g.length >= 24)));
  const grupo = (clave: string) => (agrupar === "dia" ? clave.slice(0, 7) : clave.slice(5, 7));
  const restar = (g: Par[], xs: number[]) => {
    if (!sinTemporada) return xs;
    const medias = new Map([...Map.groupBy(g.map((p, i) => ({ mes: grupo(p.clave), x: xs[i] })), (v) => v.mes)].map(([mes, vs]) => [mes, media(vs.map((v) => v.x))]));
    return xs.map((x, i) => x - medias.get(grupo(g[i].clave))!);
  };
  const deSitio = grupos.flatMap((g) => {
    const [x, y] = [restar(g, g.map((p) => p.x)), restar(g, g.map((p) => p.y))].map((v) => rangos(v).r);
    if (new Set(x).size < 3 || new Set(y).size < 3) return [];
    const persistencia = (v: number[]) => {
      const i = g.flatMap((p, k) => (k > 0 && siguiente(g[k - 1].clave, p.clave) ? [k] : []));
      return i.length >= 8 ? pearson(i.map((k) => v[k - 1]), i.map((k) => v[k])) : 0;
    };
    const k = persistencia(x) * persistencia(y);
    return [{ rho: pearson(x, y), n: g.length, efectivos: Math.min(g.length, Math.max(4, (g.length * (1 - k)) / (1 + k))) }];
  });
  if (deSitio.length === 0) return null;
  const peso = deSitio.reduce((s, e) => s + e.efectivos - 3, 0);
  const z = deSitio.reduce((s, e) => s + (e.efectivos - 3) * Math.atanh(Math.max(-0.999, Math.min(0.999, e.rho))), 0) / peso;
  const libres = mediana(deSitio.map((e) => e.efectivos)) - 3;
  const rho = Math.tanh(z);
  return { rho, pares: deSitio.reduce((s, e) => s + e.n, 0), efectivos: Math.round(libres + 3), sitios: deSitio.length, sinTemporada, clara: probabilidad(z * Math.sqrt(libres / 1.06)) < 0.05 && Math.abs(rho) >= 0.2 };
}
