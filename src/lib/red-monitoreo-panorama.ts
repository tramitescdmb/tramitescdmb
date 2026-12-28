import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { calcularIca, categoriaIca, parametroDe, sumarDias } from "@/lib/red-monitoreo";
import { tableroAgua, tableroAire } from "@/lib/red-monitoreo-analisis";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, mediana, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import type { VariablesIca7 } from "@/lib/red-monitoreo-ica7";
import { ARCHIVO, enJurisdiccion, incendiosHasta, sinArchivo } from "@/lib/red-monitoreo-incendios";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { codigoPunto, corrienteDe, CORRIENTES, cumplimiento, textoObjetivo, tramoDe, type Objetivo } from "@/lib/red-monitoreo-rios";
import { lluviaSatelite, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import type { EjemploIca7 } from "@/lib/red-monitoreo-sustento";
import territorio from "@/lib/red-monitoreo-territorio.json";

type Color = { nombre: string; fondo: string; texto: string };
export type PuntoPanorama = { id: string; codigo: string; nombre: string; red: "AIRE" | "MDC"; lat: number; lon: number; municipio: string | null; valor: string; medido: number; fecha: string; categoria: Color };
export type AguaMunicipio = { puntos: number; mediana: number; categoria: Color; cumplen: number; evaluados: number };
export type FilaMunicipio = {
  municipio: string;
  hectareas: number;
  paramo: number;
  protegida: number;
  baja: number;
  alta: number;
  aire: { ica: number; categoria: Color; estaciones: number; sobre: number } | null;
  agua: AguaMunicipio | null;
  lluvia: { mm: number; normal: number } | null;
  incendios: number;
};
export type Prioridad = { id: string; codigo: string; nombre: string; municipio: string | null; corriente: string; rio: string | null; tramo: string; uso: string; norma: string; cumplen: number; evaluados: number; peor: { parametro: string; unidad: string; valor: number; objetivo: string; veces: number } | null };

/** Meses de muestreo que resume la columna del agua: con menos, varios municipios quedan sin dato. */
export const DIAS_AGUA = 730;
export const DIAS_AIRE = 365;

/** Veces que la mediana supera el máximo del objetivo o, en el oxígeno, cuántas veces cabe en el mínimo. */
export function vecesDelObjetivo(valor: number, { min, max }: Objetivo): number {
  if (max !== undefined && valor > max) return valor / max;
  if (min !== undefined && valor < min) return valor > 0 ? min / valor : Infinity;
  return 1;
}

/** Aire y agua de cada municipio y cada punto, con lo último cargado. */
const redes = unstable_cache(
  async () => {
    const { estaciones, series } = await catalogoRed();
    const porId = new Map(estaciones.map((e) => [e.id, { ...e, municipio: municipioEstacion(e) }]));
    const de = (red: string, parametro: string) => {
      const propias = series.filter((s) => s.parametro === parametro && s.estacionId.startsWith(`${red}:`) && porId.has(s.estacionId));
      return { ids: propias.map((s) => s.estacionId), hasta: propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), "") };
    };
    const [pm, ica7] = [de("AIRE", "PM25"), de("MDC", "ICA7")];
    const rangoAire = pm.hasta ? { desde: sumarDias(pm.hasta, 1 - DIAS_AIRE), hasta: pm.hasta } : null;
    const rangoAgua = ica7.hasta ? { desde: sumarDias(ica7.hasta, 1 - DIAS_AGUA), hasta: ica7.hasta } : null;
    const [aire, agua, muestras] = await Promise.all([
      rangoAire ? tableroAire("PM25", pm.ids, rangoAire) : null,
      rangoAgua ? tableroAgua(ica7.ids, rangoAgua) : null,
      rangoAgua
        ? db.monitoreoDato.findMany({ where: { estacionId: { startsWith: "MDC:" }, fecha: { gte: new Date(rangoAgua.desde), lte: new Date(rangoAgua.hasta) } }, select: { estacionId: true, parametro: true, valor: true, menorQue: true } })
        : [],
    ]);

    const puntos: PuntoPanorama[] = [];
    for (const e of aire?.estaciones ?? []) {
      const x = porId.get(e.clave)!;
      if (x.latitud === null || x.longitud === null || e.ultimo.fecha < sumarDias(pm.hasta, -30)) continue;
      const ica = calcularIca("PM25", e.ultimo.valor)!;
      puntos.push({ id: x.id, codigo: x.codigo, nombre: x.nombre, red: "AIRE", lat: x.latitud, lon: x.longitud, municipio: x.municipio, valor: String(ica), medido: e.ultimo.valor, fecha: e.ultimo.fecha, categoria: categoriaIca(ica) });
    }
    for (const p of agua?.puntos ?? []) {
      const x = porId.get(p.estacionId)!;
      if (x.latitud === null || x.longitud === null) continue;
      puntos.push({ id: x.id, codigo: codigoPunto(x.codigo), nombre: x.nombre, red: "MDC", lat: x.latitud, lon: x.longitud, municipio: x.municipio, valor: textoIca7(p.valor), medido: p.valor, fecha: p.ultima, categoria: CATEGORIAS_AGUA[categoriaAgua(p.valor)] });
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
        id, codigo, nombre: e.nombre, municipio: e.municipio, corriente: corrienteDe(codigo).nombre,
        rio: CORRIENTES.find((c) => c.puntos.includes(codigo))?.clave ?? null,
        tramo: tramo.clave, uso: tramo.uso, norma: tramo.norma,
        cumplen: evaluados.reduce((t, x) => t + x.cumplen, 0), evaluados: evaluados.reduce((t, x) => t + x.total, 0),
        peor: peor ? { parametro: p.nombre, unidad: p.unidad ?? "", valor: peor.valor, objetivo: textoObjetivo(peor.objetivo), veces: peor.veces } : null,
      }];
    }).sort((a, b) => a.cumplen / a.evaluados - b.cumplen / b.evaluados || (b.peor?.veces ?? 0) - (a.peor?.veces ?? 0));

    const filas = Object.fromEntries(territorio.nombres.map((municipio) => {
      const delAire = (aire?.estaciones ?? []).filter((e) => porId.get(e.clave)!.municipio === municipio && e.ultimo.fecha >= sumarDias(pm.hasta, -30));
      const ica = delAire.length ? Math.max(...delAire.map((e) => calcularIca("PM25", e.ultimo.valor)!)) : null;
      const delAgua = (agua?.puntos ?? []).filter((p) => porId.get(p.estacionId)!.municipio === municipio);
      const conObjetivo = prioridades.filter((p) => p.municipio === municipio);
      const centro = delAgua.length ? mediana(delAgua.map((p) => p.valor)) : null;
      return [municipio, {
        aire: ica === null ? null : { ica, categoria: categoriaIca(ica) as Color, estaciones: delAire.length, sobre: delAire.reduce((t, e) => t + e.sobre, 0) },
        agua: centro === null ? null : { puntos: delAgua.length, mediana: centro, categoria: CATEGORIAS_AGUA[categoriaAgua(centro)] as Color, cumplen: conObjetivo.reduce((t, p) => t + p.cumplen, 0), evaluados: conObjetivo.reduce((t, p) => t + p.evaluados, 0) },
      }];
    }));
    const enTotal = (agua?.puntos ?? []).filter((p) => porId.get(p.estacionId)!.municipio).map((p) => p.valor);
    const medianaAgua = enTotal.length ? mediana(enTotal) : null;
    return { medianaAgua, rangoAire, rangoAgua, puntos, prioridades, filas, muestras: agua?.muestras ?? 0 };
  },
  ["red-monitoreo-panorama-3"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Las tres redes, los incendios y el territorio en una sola lectura por municipio. La lluvia es la estimación por satélite: es la única que cubre los 13. */
export async function panorama() {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [base, meses, inc] = await Promise.all([redes(), ultimosMeses(), incendiosHasta(hoy)]);
  const lluvia = await lluviaSatelite(meses.lluvia);
  // Con el año en curso incompleto se cuenta el último año entero del archivo: los días que faltan no son días sin incendios.
  const reciente = inc.reciente?.hasta;
  const seguido = reciente && !sinArchivo(inc, sumarDias(reciente, -364), reciente) ? { desde: sumarDias(reciente, -364), hasta: reciente } : { desde: `${ARCHIVO.hasta.slice(0, 4)}-01-01`, hasta: ARCHIVO.hasta };
  const focos = enJurisdiccion(inc, seguido.desde, seguido.hasta);
  const municipios: FilaMunicipio[] = territorio.nombres.map((municipio) => {
    const t = territorio.municipios[municipio as keyof typeof territorio.municipios];
    const l = lluvia?.municipios.find((x) => x.municipio === municipio);
    return { municipio, ...t, ...base.filas[municipio], lluvia: l && Number.isFinite(l.mm) ? { mm: l.mm, normal: l.normal } : null, incendios: focos.filter((f) => f.municipio === municipio).length };
  });
  return { ...base, municipios, focos, rangoIncendios: seguido, mesLluvia: lluvia ? meses.lluvia : null, lluviaTotal: lluvia?.total ?? null };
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
