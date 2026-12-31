import { cuandoMuestra } from "@/lib/red-monitoreo-formato";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { calcularIca, categoriaIca, fechaValida, parametroDe, sumarDias, type Rango } from "@/lib/red-monitoreo";
import { carga, cargaAdmisible, muestrasCarga } from "@/lib/red-monitoreo-cargas";
import { tableroAgua, tableroAire } from "@/lib/red-monitoreo-analisis";
import { catalogoRed, disponibilidad, ETIQUETA_CACHE, type Busqueda } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, mediana, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import type { VariablesIca7 } from "@/lib/red-monitoreo-ica7";
import { ARCHIVO, enJurisdiccion, incendiosHasta, sinArchivo, type Incendios } from "@/lib/red-monitoreo-incendios";
import { municipioEstacion, veredaDe } from "@/lib/red-monitoreo-municipios";
import { codigoPunto, corrienteDe, CORRIENTES, cumplimiento, textoObjetivo, tramoDe, type Objetivo } from "@/lib/red-monitoreo-rios";
import { lluviaMeses, PRIMER_MES, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";
import type { EjemploIca7 } from "@/lib/red-monitoreo-sustento";
import territorio from "@/lib/red-monitoreo-territorio.json";

type Color = { nombre: string; fondo: string; texto: string };
export type PuntoPanorama = { id: string; codigo: string; nombre: string; red: "AIRE" | "MDC"; lat: number; lon: number; municipio: string | null; valor: string; medido: number; fecha: string; categoria: Color; carga?: CargaPunto; /** Qué es `valor`. Sin él, el ICA o el ICA7. */ rotulo?: string };
/** DBO5 en kg/día de la última muestra con caudal. `admite` es null donde el tramo no tiene objetivo o no se puede saber si lo pasa. */
export type CargaPunto = { caudal: number; concentracion: number; menorQue: boolean; fecha: string; kg: number; admite: number | null; /** DBO5 máxima del tramo, en mg/L. Null si el punto no tiene objetivo de calidad. */ objetivo: number | null; norma: string | null; corriente: string };
export type CargaMunicipio = { puntos: number; mayor: CargaPunto & { codigo: string }; pasan: number; evaluados: number };
export type AguaMunicipio = { puntos: number; mediana: number; categoria: Color; cumplen: number; evaluados: number };
export type FilaMunicipio = {
  municipio: string;
  hectareas: number;
  paramo: number;
  protegida: number;
  /** Hectáreas en páramo, en área protegida o en las dos, contadas una sola vez. */
  conservacion: number;
  baja: number;
  alta: number;
  aire: { ica: number; categoria: Color; estaciones: number; sobre: number; /** El contaminante con el ICA más alto, si no es el PM2.5 (artículo 20 de la Resolución 2254 de 2017). */ peor?: { ica: number; categoria: string; contaminante: string } | null } | null;
  agua: AguaMunicipio | null;
  carga: CargaMunicipio | null;
  lluvia: { mm: number; normal: number } | null;
  /** Null si el periodo queda por fuera del archivo de la NASA. */
  incendios: number | null;
};
export type Prioridad = { id: string; codigo: string; nombre: string; municipio: string | null; lat: number | null; lon: number | null; vereda: string | null; corriente: string; rio: string | null; tramo: string; uso: string; norma: string; cumplen: number; evaluados: number; peor: { parametro: string; unidad: string; valor: number; objetivo: string; veces: number; /** Fecha o fechas de las muestras del parámetro. */ cuando?: string } | null };

/** Meses de muestreo que resume la columna del agua: con menos, varios municipios quedan sin dato. */
export const DIAS_AGUA = 730;
export const DIAS_AIRE = 365;

/** Veces que la mediana supera el máximo del objetivo o, en el oxígeno, cuántas veces cabe en el mínimo. */
export function vecesDelObjetivo(valor: number, { min, max }: Objetivo): number {
  if (max !== undefined && valor > max) return valor / max;
  if (min !== undefined && valor < min) return valor > 0 ? min / valor : Infinity;
  return 1;
}

/** Lo que resume la carga de un grupo de puntos: el de mayor carga y cuántos llevan más de lo que admite su objetivo. Las cargas no se suman: la de arriba pasa también por los puntos de abajo. */
export function resumirCargas(puntos: PuntoPanorama[]): CargaMunicipio | null {
  const conCarga = puntos.flatMap((p) => (p.carga ? [{ ...p.carga, codigo: p.codigo }] : []));
  if (!conCarga.length) return null;
  const evaluados = conCarga.filter((c) => c.admite !== null);
  return { puntos: conCarga.length, mayor: conCarga.reduce((a, b) => (b.kg > a.kg ? b : a)), pasan: evaluados.filter((c) => c.kg > c.admite!).length, evaluados: evaluados.length };
}

/** Los demás contaminantes con índice: la norma informa el más desfavorable de todos. */
const OTROS_ICA = [["PM10", "PM10"], ["O38H", "ozono"], ["SO21H", "dióxido de azufre"], ["NO21H", "dióxido de nitrógeno"], ["CO8H", "monóxido de carbono"]] as const;

/** Aire y agua de cada municipio y cada punto: lo último cargado (sin periodo) o lo medido entre dos fechas. */
const redes = unstable_cache(
  async (desde: string | null, hasta: string | null) => {
    const periodo = desde && hasta ? { desde, hasta } : null;
    const { estaciones, series } = await catalogoRed();
    const porId = new Map(estaciones.map((e) => [e.id, { ...e, municipio: municipioEstacion(e) }]));
    const de = (red: string, parametro: string) => {
      const propias = series.filter((s) => s.parametro === parametro && s.estacionId.startsWith(`${red}:`) && porId.has(s.estacionId));
      return { ids: propias.map((s) => s.estacionId), hasta: propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), "") };
    };
    const [pm, ica7] = [de("AIRE", "PM25"), de("MDC", "ICA7")];
    const rangoAire = periodo ? hastaElDato(periodo, pm.hasta) : (pm.hasta ? { desde: sumarDias(pm.hasta, 1 - DIAS_AIRE), hasta: pm.hasta } : null);
    // Las muestras de agua terminan en la última de cualquier variable, tenga o no ICA7.
    const ultimaMuestra = series.reduce((m, s) => (s.estacionId.startsWith("MDC:") && s.hasta > m ? s.hasta : m), "");
    const rangoAgua = periodo ? hastaElDato(periodo, ultimaMuestra) : (ica7.hasta ? { desde: sumarDias(ica7.hasta, 1 - DIAS_AGUA), hasta: ica7.hasta } : null);
    const otros = OTROS_ICA.map(([parametro, contaminante]) => ({ parametro, contaminante, ids: de("AIRE", parametro).ids }));
    const [aire, agua, muestras, delResto] = await Promise.all([
      rangoAire ? tableroAire("PM25", pm.ids, rangoAire) : null,
      rangoAgua ? tableroAgua(ica7.ids, rangoAgua) : null,
      rangoAgua
        ? db.monitoreoDato.findMany({ where: { estacionId: { startsWith: "MDC:" }, fecha: { gte: new Date(rangoAgua.desde), lte: new Date(rangoAgua.hasta) } }, select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true } })
        : [],
      rangoAire ? Promise.all(otros.map(async (o) => ({ ...o, estaciones: o.ids.length ? (await tableroAire(o.parametro, o.ids, rangoAire)).estaciones : [] }))) : [],
    ]);

    const conCarga = new Map<string, CargaPunto>();
    const deCarga = muestras.filter((m) => m.parametro === "CAUDAL" || m.parametro === "DBO5");
    for (const m of muestrasCarga(deCarga.map((d) => ({ ...d, codigo: codigoPunto(porId.get(d.estacionId)?.codigo ?? ""), fecha: d.fecha.toISOString().slice(0, 10) })), "DBO5")) {
      if ((conCarga.get(m.codigo)?.fecha ?? "") > m.fecha) continue;
      const kg = carga(m.caudal, m.concentracion);
      const [admisible] = cargaAdmisible([{ ...m, carga: kg }], "DBO5");
      const tramo = tramoDe(m.codigo);
      const objetivo = tramo?.objetivos.DBO5?.max ?? null;
      conCarga.set(m.codigo, { caudal: m.caudal, concentracion: m.concentracion, menorQue: m.menorQue, fecha: m.fecha, kg, admite: admisible?.admite ?? null, objetivo, norma: objetivo === null ? null : tramo!.norma, corriente: corrienteDe(m.codigo).nombre });
    }

    // Sin periodo se muestra el último día de cada estación; con periodo, su día típico: la mediana de los días válidos.
    const estacionesAire = (aire?.estaciones ?? []).filter((e) => periodo || e.ultimo.fecha >= sumarDias(pm.hasta, -30)).map((e) => ({ ...e, medido: periodo ? e.mediana : e.ultimo.valor }));
    const puntos: PuntoPanorama[] = [];
    for (const e of estacionesAire) {
      const x = porId.get(e.clave)!;
      if (x.latitud === null || x.longitud === null) continue;
      const ica = calcularIca("PM25", e.medido)!;
      puntos.push({ id: x.id, codigo: x.codigo, nombre: x.nombre, red: "AIRE", lat: x.latitud, lon: x.longitud, municipio: x.municipio, valor: String(ica), medido: e.medido, fecha: e.ultimo.fecha, categoria: categoriaIca(ica) });
    }
    for (const p of agua?.puntos ?? []) {
      const x = porId.get(p.estacionId)!;
      if (x.latitud === null || x.longitud === null) continue;
      puntos.push({ id: x.id, codigo: codigoPunto(x.codigo), nombre: x.nombre, red: "MDC", lat: x.latitud, lon: x.longitud, municipio: x.municipio, valor: textoIca7(p.valor), medido: p.valor, fecha: p.ultima, categoria: CATEGORIAS_AGUA[categoriaAgua(p.valor)], carga: conCarga.get(codigoPunto(x.codigo)) });
    }

    // Una muestra puede traer caudal y DBO5 sin las siete variables del ICA7: el punto entra solo con su carga.
    const conIndice = new Set(puntos.map((p) => p.codigo));
    for (const x of porId.values()) {
      const codigo = codigoPunto(x.codigo);
      const suya = x.red === "MDC" && !conIndice.has(codigo) && conCarga.get(codigo);
      if (!suya || x.latitud === null || x.longitud === null) continue;
      conIndice.add(codigo);
      puntos.push({ id: x.id, codigo, nombre: x.nombre, red: "MDC", lat: x.latitud, lon: x.longitud, municipio: x.municipio, valor: "–", medido: 0, fecha: suya.fecha, categoria: { nombre: "Sin ICA7", fondo: "#d6d3c9", texto: "#000000" }, carga: suya });
    }

    const prioridades: Prioridad[] = [...Map.groupBy(muestras, (m) => m.estacionId)].flatMap(([id, ms]) => {
      const e = porId.get(id);
      const codigo = e && codigoPunto(e.codigo);
      const tramo = codigo ? tramoDe(codigo) : null;
      if (!e || !codigo || !tramo) return [];
      const evaluados = Object.entries(tramo.objetivos).flatMap(([parametro, objetivo]) => {
        const propias = ms.filter((m) => m.parametro === parametro);
        const r = cumplimiento(propias, objetivo);
        if (!r.total) return [];
        const valor = mediana(propias.map((m) => m.valor));
        return [{ ...r, parametro, valor, objetivo, veces: vecesDelObjetivo(valor, objetivo) }];
      });
      if (!evaluados.length) return [];
      const peor = evaluados.filter((x) => x.veces > 1).sort((a, b) => b.veces - a.veces)[0];
      const p = peor && parametroDe("MDC", peor.parametro)!;
      return [{
        id, codigo, nombre: e.nombre, municipio: e.municipio, lat: e.latitud, lon: e.longitud, vereda: e.latitud !== null && e.longitud !== null ? veredaDe(e.latitud, e.longitud) : null, corriente: corrienteDe(codigo).nombre,
        rio: CORRIENTES.find((c) => c.puntos.includes(codigo))?.clave ?? null,
        tramo: tramo.clave, uso: tramo.uso, norma: tramo.norma,
        cumplen: evaluados.reduce((t, x) => t + x.cumplen, 0), evaluados: evaluados.reduce((t, x) => t + x.total, 0),
        peor: peor ? { parametro: p.nombre, unidad: p.unidad ?? "", valor: peor.valor, objetivo: textoObjetivo(peor.objetivo), veces: peor.veces, cuando: cuandoMuestra(ms.filter((m) => m.parametro === peor.parametro).map((m) => m.fecha.toISOString().slice(0, 10))) } : null,
      }];
    }).sort((a, b) => a.cumplen / a.evaluados - b.cumplen / b.evaluados || (b.peor?.veces ?? 0) - (a.peor?.veces ?? 0));

    const filas = Object.fromEntries(territorio.nombres.map((municipio) => {
      const delAire = estacionesAire.filter((e) => porId.get(e.clave)!.municipio === municipio);
      const ica = delAire.length ? Math.max(...delAire.map((e) => calcularIca("PM25", e.medido)!)) : null;
      const masAlto = delResto
        .flatMap((o) => o.estaciones.filter((e) => porId.get(e.clave)!.municipio === municipio && (periodo || e.ultimo.fecha >= sumarDias(pm.hasta, -30))).map((e) => ({ contaminante: o.contaminante, ica: calcularIca(o.parametro, periodo ? e.mediana : e.ultimo.valor)! })))
        .reduce<{ contaminante: string; ica: number } | null>((m, x) => (x.ica > (m?.ica ?? ica ?? 0) ? x : m), null);
      const delAgua = (agua?.puntos ?? []).filter((p) => porId.get(p.estacionId)!.municipio === municipio);
      const conObjetivo = prioridades.filter((p) => p.municipio === municipio);
      const centro = delAgua.length ? mediana(delAgua.map((p) => p.valor)) : null;
      return [municipio, {
        aire: ica === null ? null : { ica, categoria: categoriaIca(ica) as Color, estaciones: delAire.length, sobre: delAire.reduce((t, e) => t + e.sobre, 0), peor: masAlto && { ...masAlto, categoria: categoriaIca(masAlto.ica).nombre } },
        agua: centro === null ? null : { puntos: delAgua.length, mediana: centro, categoria: CATEGORIAS_AGUA[categoriaAgua(centro)] as Color, cumplen: conObjetivo.reduce((t, p) => t + p.cumplen, 0), evaluados: conObjetivo.reduce((t, p) => t + p.evaluados, 0) },
        carga: resumirCargas(puntos.filter((p) => p.municipio === municipio)),
      }];
    }));
    const enTotal = (agua?.puntos ?? []).filter((p) => porId.get(p.estacionId)!.municipio).map((p) => p.valor);
    const medianaAgua = enTotal.length ? mediana(enTotal) : null;
    return { medianaAgua, rangoAire, rangoAgua, puntos, prioridades, filas, muestras: agua?.muestras ?? 0 };
  },
  ["red-monitoreo-panorama-9"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Las zonas por visitar salen del último año con muestras de agua. Si apenas empieza y tiene menos de la mitad de los puntos del anterior, se usa el anterior. */
export function anioZonas(puntosPorAnio: Record<string, number>): string | null {
  const [ultimo, anterior] = Object.keys(puntosPorAnio).sort().reverse();
  return ultimo ? (anterior && Number(ultimo) - Number(anterior) === 1 && puntosPorAnio[ultimo] < puntosPorAnio[anterior] / 2 ? anterior : ultimo) : null;
}

/** Las fechas de las muestras con las que se calculan las zonas, sin importar el periodo elegido. */
export async function rangoZonas(): Promise<Rango | null> {
  const { series } = await catalogoRed();
  const ultima = series.filter((s) => s.estacionId.startsWith("MDC:") && s.parametro === "ICA7").reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
  if (!ultima) return null;
  const anio = Number(ultima.slice(0, 4));
  const puntos = await Promise.all([anio, anio - 1].map(async (a) => [String(a), (await puntosConMuestra(a)).length] as const));
  const elegido = anioZonas(Object.fromEntries(puntos.filter(([, n]) => n)));
  return { desde: `${elegido ?? anio}-01-01`, hasta: elegido === String(anio - 1) ? `${elegido}-12-31` : ultima };
}
const puntosConMuestra = unstable_cache(
  (anio: number) => db.monitoreoDato.findMany({ where: { estacionId: { startsWith: "MDC:" }, parametro: "ICA7", fecha: { gte: new Date(`${anio}-01-01`), lte: new Date(`${anio}-12-31`) } }, distinct: ["estacionId"], select: { estacionId: true } }),
  ["red-monitoreo-puntos-anio"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Años que se ofrecen con un toque; los anteriores se eligen por fecha. */
const ANIOS = 10;

/** Fechas que se pueden pedir y años con muestras de agua o PM2.5. */
export async function periodosPanorama() {
  const [{ series, meses }, inc] = await Promise.all([catalogoRed(), incendiosHasta(hoyBogota())]);
  const datos = disponibilidad(series.filter((s) => s.estacionId.startsWith("MDC:") || s.parametro === "PM25"));
  if (!datos) return null;
  // El calendario llega hasta el dato más nuevo de cualquier tema, y cada tema dice hasta cuándo tiene los suyos.
  const calor = ultimoCalor(inc);
  const limites = calor && calor > datos.hasta ? { desde: datos.desde, hasta: calor } : datos;
  const todos = new Set([...meses.MDC, ...meses.AIRE]);
  for (let m = datos.hasta.slice(0, 7); m <= limites.hasta.slice(0, 7); m = sumarMeses(m, 1)) todos.add(m);
  const conDatos = [...todos].sort();
  return { limites, meses: conDatos.filter((m) => m >= limites.desde.slice(0, 7)), anios: [...new Set(conDatos.map((m) => m.slice(0, 4)))].slice(-ANIOS) };
}

const hoyBogota = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

/** El último día con puntos de calor, si van seguidos desde el archivo anual. Null: solo está el archivo. */
const ultimoCalor = (inc: Incendios) => (inc.reciente && !sinArchivo(inc, ARCHIVO.hasta, inc.reciente.hasta) ? inc.reciente.hasta : null);

/** La parte del periodo que alcanzan los datos de un tema, que terminan en `ultimo`. Null: el periodo es posterior. */
export const hastaElDato = (periodo: Rango, ultimo: string): Rango | null =>
  periodo.desde > ultimo ? null : { desde: periodo.desde, hasta: periodo.hasta < ultimo ? periodo.hasta : ultimo };

/** El periodo de la dirección, dentro de las fechas con datos. Null: lo último cargado. */
export function leerPeriodoPanorama(sp: Busqueda, limites: Rango | undefined): Rango | null {
  const uno = (k: string) => fechaValida([sp[k]].flat()[0]);
  const [a, b] = [uno("desde"), uno("hasta")];
  if (!limites || !a || !b) return null;
  const dentro = (f: string) => (f < limites.desde ? limites.desde : f > limites.hasta ? limites.hasta : f);
  return a <= b ? { desde: dentro(a), hasta: dentro(b) } : { desde: dentro(b), hasta: dentro(a) };
}

/** Los meses enteros que caben en el periodo, hasta el último que publicó el satélite. */
export function mesesEnteros({ desde, hasta }: Rango, ultimo: string): Rango | null {
  const a = desde.endsWith("-01") ? desde.slice(0, 7) : sumarMeses(desde.slice(0, 7), 1);
  const b = Number(hasta.slice(8)) === diasDelMes(hasta.slice(0, 7)) ? hasta.slice(0, 7) : sumarMeses(hasta.slice(0, 7), -1);
  const r = { desde: a < PRIMER_MES ? PRIMER_MES : a, hasta: b > ultimo ? ultimo : b };
  return r.desde <= r.hasta ? r : null;
}

/** Las tres redes, los incendios y el territorio en una sola lectura por municipio. La lluvia es la estimación por satélite: es la única que cubre los 13. */
export async function panorama(periodo: Rango | null = null) {
  const [base, ultimos, inc] = await Promise.all([redes(periodo?.desde ?? null, periodo?.hasta ?? null), ultimosMeses(), incendiosHasta(hoyBogota())]);
  const rangoLluvia = periodo ? mesesEnteros(periodo, ultimos.lluvia) : { desde: ultimos.lluvia, hasta: ultimos.lluvia };
  const lluvia = rangoLluvia && (await lluviaMeses(rangoLluvia.desde, rangoLluvia.hasta));
  // Con el año en curso incompleto se cuenta hasta el último año entero del archivo: los días que faltan no son días sin incendios.
  const ultimoDia = ultimoCalor(inc) ?? ARCHIVO.hasta;
  const pedido = periodo ?? (ultimoDia === ARCHIVO.hasta ? { desde: `${ARCHIVO.hasta.slice(0, 4)}-01-01`, hasta: ARCHIVO.hasta } : { desde: sumarDias(ultimoDia, -364), hasta: ultimoDia });
  const cubierto = { desde: pedido.desde < ARCHIVO.desde ? ARCHIVO.desde : pedido.desde, hasta: pedido.hasta > ultimoDia ? ultimoDia : pedido.hasta };
  const rangoIncendios = cubierto.desde <= cubierto.hasta ? cubierto : null;
  const focos = rangoIncendios ? enJurisdiccion(inc, rangoIncendios.desde, rangoIncendios.hasta) : [];
  const municipios: FilaMunicipio[] = territorio.nombres.map((municipio) => {
    const t = territorio.municipios[municipio as keyof typeof territorio.municipios];
    const l = lluvia?.municipios.find((x) => x.municipio === municipio);
    return { municipio, ...t, ...base.filas[municipio], lluvia: l?.meses ? { mm: l.mm, normal: l.normal } : null, incendios: rangoIncendios && focos.filter((f) => f.municipio === municipio).length };
  });
  return { ...base, periodo, municipios, focos, calor: { desde: ARCHIVO.desde, hasta: ultimoDia }, rangoIncendios, rangoLluvia: lluvia ? rangoLluvia : null, lluviaPedida: rangoLluvia !== null, lluviaTotal: lluvia?.total ?? null };
}
export type Panorama = Awaited<ReturnType<typeof panorama>>;

/** La muestra más reciente del lugar, con las variables del ICA7: ilustra la fórmula con datos reales. */
export async function ejemploIca7(puntos: PuntoPanorama[], municipio: string | null): Promise<EjemploIca7 | null> {
  const punto = puntos.filter((x) => x.red === "MDC" && (municipio ? x.municipio === municipio : x.municipio)).reduce<PuntoPanorama | null>((a, b) => (!a || b.fecha > a.fecha ? b : a), null);
  if (!punto) return null;
  const datos = await db.monitoreoDato.findMany({ where: { estacionId: punto.id, fecha: new Date(punto.fecha) }, select: { parametro: true, valor: true } });
  const de = (parametro: string) => datos.find((d) => d.parametro === parametro)?.valor;
  const variables = { saturacion: de("SATURACION"), sst: de("SOLIDOSSUSPENDIDOS"), dqo: de("DQO"), conductividad: de("CONDUCTIVIDAD"), nitrogeno: de("NITROGENOTOTAL"), fosforo: de("FOSFOROTOTAL"), ph: de("PH"), coliformes: de("COLIFORMESFECALES") };
  return Object.values(variables).includes(undefined) ? null : { codigo: punto.codigo, fecha: punto.fecha, variables: variables as VariablesIca7 };
}
export const MALLA = territorio.malla;
