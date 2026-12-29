import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { Rango } from "@/lib/red-monitoreo";
import { aniosComparables, type Avance } from "@/lib/red-monitoreo-avance";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { avancePorParametro, CON_DETALLE, caudalYCalidad, cuatroCargas, frenteAJurisdiccion, incendiosPorVereda, lluviaDelAnio, motivosPorPunto, pesoTerritorial, porParametro, porTipo, type Bloque, type MuestraPunto } from "@/lib/red-monitoreo-detalle";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, enJurisdiccion, incendiosHasta, sinArchivo } from "@/lib/red-monitoreo-incendios";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import type { Panorama } from "@/lib/red-monitoreo-panorama";
import { totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import { lluviaPorMes, PRIMER_MES } from "@/lib/red-monitoreo-satelite";
import { sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";

const PARAMETROS = ["CAUDAL", "ICOMO", "ICOSUS", "ICOMI", "DBO5", "SOLIDOSSUSPENDIDOS", "NITROGENOTOTAL", "FOSFOROTOTAL", "COLIFORMESFECALES", "OD", "PH", "NITRATOS", "DQO"];

const leer = unstable_cache(
  async (municipio: string | null, puntos: readonly string[] | null, desde: string, hasta: string): Promise<MuestraPunto[]> => {
    const { estaciones } = await catalogoRed();
    const codigos = new Map(estaciones.filter((e) => e.red === "MDC" && (puntos ? puntos.includes(codigoPunto(e.codigo)) : municipioEstacion(e) === municipio)).map((e) => [e.id, codigoPunto(e.codigo)]));
    const datos = await db.monitoreoDato.findMany({ where: { estacionId: { in: [...codigos.keys()] }, parametro: { in: PARAMETROS }, fecha: { gte: new Date(desde), lte: new Date(hasta) } }, select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true } });
    return datos.map(({ estacionId, fecha, ...d }) => ({ ...d, codigo: codigos.get(estacionId)!, fecha: fecha.toISOString().slice(0, 10) }));
  },
  ["red-monitoreo-detalle-1"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

const presentes = (xs: (Bloque | null)[]) => xs.filter((x): x is Bloque => x !== null);

/** El tipo de contaminación y la relación con el caudal en los puntos de una corriente. */
export async function detalleCorriente(nombre: string, puntos: readonly string[], { desde, hasta }: Rango): Promise<Bloque[]> {
  const muestras = await leer(null, puntos, desde, hasta);
  const lugar = `la corriente ${nombre}`;
  return presentes([porTipo(muestras, lugar, intervalo(desde, hasta)), caudalYCalidad(muestras, lugar)]);
}

/** Doce meses de lluvia que terminan en `hasta`. */
export async function detalleLluvia(municipio: string, hasta: string): Promise<Bloque | null> {
  const desde = sumarMeses(hasta, -11);
  const meses = await lluviaPorMes(desde < PRIMER_MES ? PRIMER_MES : desde, hasta);
  return meses && lluviaDelAnio(meses.flatMap(({ mes, municipios }) => municipios.filter((m) => m.municipio === municipio && Number.isFinite(m.mm)).map(({ mm, normal }) => ({ mes, mm, normal }))), municipio);
}

/** El desglose de un municipio en todas las vistas. Vacío si el municipio no lo tiene. */
export async function detalleMunicipio(p: Panorama, avance: Avance, municipio: string): Promise<Bloque[]> {
  if (!CON_DETALLE.includes(municipio)) return [];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [muestras, lluvia, inc] = await Promise.all([
    p.rangoAgua ? leer(municipio, null, p.rangoAgua.desde, p.rangoAgua.hasta) : [],
    p.rangoLluvia ? detalleLluvia(municipio, p.rangoLluvia.hasta) : null,
    incendiosHasta(hoy),
  ]);
  const fechas = p.rangoAgua ? intervalo(p.rangoAgua.desde, p.rangoAgua.hasta) : "";
  // Lo reciente solo cuenta si no deja días sin archivo en el medio: esos días no son días sin incendios.
  const hasta = inc.reciente && !sinArchivo(inc, ARCHIVO.hasta, inc.reciente.hasta) ? inc.reciente.hasta : ARCHIVO.hasta;
  return presentes([
    frenteAJurisdiccion(p.municipios, totalJurisdiccion(p), municipio),
    motivosPorPunto(muestras, municipio, fechas),
    porParametro(muestras, municipio, fechas),
    porTipo(muestras, municipio, fechas),
    avancePorParametro(avance.puntos.filter((x) => x.municipio === municipio), aniosComparables(avance), avance.actual, municipio),
    cuatroCargas(muestras, municipio),
    caudalYCalidad(muestras, municipio),
    lluvia,
    incendiosPorVereda(enJurisdiccion(inc, ARCHIVO.desde, hasta).filter((f) => f.municipio === municipio), municipio, { desde: ARCHIVO.desde, hasta }),
    pesoTerritorial(p.municipios, municipio),
  ]);
}
