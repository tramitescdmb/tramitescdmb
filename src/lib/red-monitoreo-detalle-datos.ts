import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { Rango } from "@/lib/red-monitoreo";
import { aniosComparables, type Avance } from "@/lib/red-monitoreo-avance";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { avancePorParametro, caudalYCalidad, cuatroCargas, frenteAJurisdiccion, incendiosPorVereda, listaCompleta, lluviaDelAnio, motivosPorPunto, pesoTerritorial, porParametro, porTipo, type Bloque, type MuestraPunto } from "@/lib/red-monitoreo-detalle";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, enJurisdiccion, incendiosHasta, sinArchivo } from "@/lib/red-monitoreo-incendios";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import type { Panorama } from "@/lib/red-monitoreo-panorama";
import { totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import { lluviaPorMes, lluviaZonaPorMes, PRIMER_MES } from "@/lib/red-monitoreo-satelite";
import { sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";

const PARAMETROS = ["CAUDAL", "ICOMO", "ICOSUS", "ICOMI", "DBO5", "SOLIDOSSUSPENDIDOS", "NITROGENOTOTAL", "FOSFOROTOTAL", "COLIFORMESFECALES", "OD", "PH", "NITRATOS", "DQO"];

const leer = unstable_cache(
  async (desde: string, hasta: string): Promise<(MuestraPunto & { municipio: string | null })[]> => {
    const { estaciones } = await catalogoRed();
    const puntos = new Map(estaciones.filter((e) => e.red === "MDC").map((e) => [e.id, { codigo: codigoPunto(e.codigo), municipio: municipioEstacion(e) }]));
    const datos = await db.monitoreoDato.findMany({ where: { estacionId: { in: [...puntos.keys()] }, parametro: { in: PARAMETROS }, fecha: { gte: new Date(desde), lte: new Date(hasta) } }, select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true } });
    return datos.map(({ estacionId, fecha, ...d }) => ({ ...d, ...puntos.get(estacionId)!, fecha: fecha.toISOString().slice(0, 10) }));
  },
  ["red-monitoreo-detalle-2"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

const presentes = (xs: (Bloque | null)[]) => xs.filter((x): x is Bloque => x !== null);

/** El tipo de contaminación y la relación con el caudal en los puntos de una corriente. */
export async function detalleCorriente(nombre: string, puntos: readonly string[], { desde, hasta }: Rango): Promise<Bloque[]> {
  const muestras = (await leer(desde, hasta)).filter((m) => puntos.includes(m.codigo));
  const lugar = `la corriente ${nombre}`;
  return presentes([porTipo(muestras, lugar, intervalo(desde, hasta)), caudalYCalidad(muestras, lugar)]);
}

type LluviaMunicipios = NonNullable<Awaited<ReturnType<typeof lluviaPorMes>>>;
const haceDoce = (hasta: string) => {
  const desde = sumarMeses(hasta, -11);
  return desde < PRIMER_MES ? PRIMER_MES : desde;
};
const doceMeses = (hasta: string) => lluviaPorMes(haceDoce(hasta), hasta);
const lluviaDe = (meses: LluviaMunicipios, municipio: string) => lluviaDelAnio(meses.flatMap(({ mes, municipios }) => municipios.filter((m) => m.municipio === municipio && Number.isFinite(m.mm)).map(({ mm, normal }) => ({ mes, mm, normal }))), municipio);

/** Doce meses de lluvia que terminan en `hasta`. */
export async function detalleLluvia(municipio: string, hasta: string): Promise<Bloque | null> {
  const meses = await doceMeses(hasta);
  return meses && lluviaDe(meses, municipio);
}

/** El desglose de cada municipio en todas las vistas y, con el nombre vacío, el de toda la jurisdicción. Todos traen los mismos análisis. */
export async function detalleMunicipios(p: Panorama, avance: Avance, municipios: readonly string[]): Promise<Record<string, Bloque[]>> {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const conTotal = municipios.includes("") && p.rangoLluvia;
  const [todas, lluvia, lluviaTotal, inc] = await Promise.all([p.rangoAgua ? leer(p.rangoAgua.desde, p.rangoAgua.hasta) : [], p.rangoLluvia ? doceMeses(p.rangoLluvia.hasta) : null, conTotal ? lluviaZonaPorMes(haceDoce(conTotal.hasta), conTotal.hasta) : null, incendiosHasta(hoy)]);
  const fechas = p.rangoAgua ? intervalo(p.rangoAgua.desde, p.rangoAgua.hasta) : "";
  // Lo reciente solo cuenta si no deja días sin archivo en el medio: esos días no son días sin incendios.
  const hasta = inc.reciente && !sinArchivo(inc, ARCHIVO.hasta, inc.reciente.hasta) ? inc.reciente.hasta : ARCHIVO.hasta;
  const focos = enJurisdiccion(inc, ARCHIVO.desde, hasta);
  const total = totalJurisdiccion(p);
  const anios = aniosComparables(avance);
  return Object.fromEntries(municipios.map((municipio) => {
    const lugar = municipio || "la jurisdicción";
    const suyo = (x: { municipio: string | null }) => (municipio ? x.municipio === municipio : x.municipio !== null);
    const muestras = todas.filter(suyo);
    // El nombre de una vereda se repite entre municipios.
    const suyos = focos.filter(suyo).map((f) => (municipio || !f.vereda ? f : { ...f, vereda: `${f.vereda} (${f.municipio})` }));
    return [municipio, listaCompleta([
      frenteAJurisdiccion(p.municipios, total, municipio),
      motivosPorPunto(muestras, lugar, fechas),
      porParametro(muestras, lugar, fechas),
      porTipo(muestras, lugar, fechas),
      avancePorParametro(avance.puntos.filter(suyo), anios, avance.actual, lugar),
      cuatroCargas(muestras, lugar),
      caudalYCalidad(muestras, lugar),
      municipio ? lluvia && lluviaDe(lluvia, municipio) : lluviaTotal && lluviaDelAnio(lluviaTotal, lugar),
      incendiosPorVereda(suyos, lugar, { desde: ARCHIVO.desde, hasta }),
      pesoTerritorial(p.municipios, municipio),
    ], lugar)];
  }));
}
