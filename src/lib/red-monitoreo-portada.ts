import { unstable_cache } from "next/cache";
import { calcularIca, categoriaIca, esDerivada, sumarDias, type Red } from "@/lib/red-monitoreo";
import { tableroAgua, tableroAire, tableroLluvia } from "@/lib/red-monitoreo-analisis";
import { sitioDe } from "@/lib/red-monitoreo-constructor";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, MESES, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { CODIGOS_INDICE } from "@/lib/red-monitoreo-indices-carga";
import { esAutomatica } from "@/lib/red-monitoreo-visor";

export type CifraRed = { valor: string; categoria: string; rotulo: string; fondo: string; texto: string };

const AZUL = { fondo: "#d7ecfb", texto: "#0c4a6e" };

/** La cifra más reciente de cada red, con el color de su categoría. Es la misma que abre su tablero. */
export const cifrasRedes = unstable_cache(
  async (): Promise<Partial<Record<Red, CifraRed>>> => {
    const { estaciones, series } = await catalogoRed();
    const existe = new Set(estaciones.map((e) => e.id));
    const de = (red: Red, parametro: string) => {
      const propias = series.filter((s) => s.parametro === parametro && s.estacionId.startsWith(`${red}:`) && existe.has(s.estacionId));
      return { ids: propias.map((s) => s.estacionId), hasta: propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), "") };
    };
    const [aire, agua, lluvia] = [de("AIRE", "PM25"), de("MDC", "ICA7"), de("RHC", "PRECIPITACION")];
    const [a, m, l] = await Promise.all([
      aire.hasta ? tableroAire("PM25", aire.ids, { desde: sumarDias(aire.hasta, -30), hasta: aire.hasta }) : null,
      agua.hasta ? tableroAgua(agua.ids, { desde: `${agua.hasta.slice(0, 7)}-01`, hasta: agua.hasta }) : null,
      lluvia.hasta ? tableroLluvia(lluvia.ids, { desde: sumarDias(lluvia.hasta, -400), hasta: lluvia.hasta }) : null,
    ]);
    const salida: Partial<Record<Red, CifraRed>> = {};
    if (a?.estaciones.length) {
      const ultimo = a.estaciones.reduce((x, e) => (e.ultimo.fecha > x ? e.ultimo.fecha : x), "");
      const ica = Math.max(...a.estaciones.filter((e) => e.ultimo.fecha === ultimo).map((e) => calcularIca("PM25", e.ultimo.valor)!));
      const c = categoriaIca(ica);
      salida.AIRE = { valor: String(ica), categoria: c.nombre, rotulo: "ICA del aire, PM2.5", fondo: c.fondo, texto: c.texto };
    }
    if (m?.ultimoMes) {
      const c = CATEGORIAS_AGUA[categoriaAgua(m.ultimoMes.valor)];
      salida.MDC = { valor: textoIca7(m.ultimoMes.valor), categoria: c.nombre, rotulo: "ICA7, mediana del mes", fondo: c.fondo, texto: c.texto };
    }
    const mes = l?.reciente?.ultimo;
    if (mes) salida.RHC = { valor: `${Math.round(mes.valor).toLocaleString("es-CO")} mm`, categoria: `${MESES[mes.mes]} de ${mes.anio}`, rotulo: "Lluvia media del mes", ...AZUL };
    return salida;
  },
  ["red-monitoreo-cifras-redes-1"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Lo que se midió: sin los índices que calcula el SIC ni los máximos y niveles que salen de los datos por hora. */
export const seriesMedidas = <T extends { estacionId: string; parametro: string }>(series: T[]) =>
  series.filter((s) => !CODIGOS_INDICE.includes(s.parametro) && !esDerivada(s.estacionId.split(":")[0], s.parametro));

/** La lluvia, temperatura y humedad de las estaciones automáticas están en el aire y en hidrometeorología: en los totales van una vez. */
export const sinRepetidas = <T extends { estacionId: string }>(series: T[]) => series.filter((s) => !esAutomatica({ id: s.estacionId }));

/** Tamaño de lo que el SIC tiene cargado de la red: abre la minería de datos. */
export async function totalesRed() {
  const { series } = await catalogoRed();
  const medidas = seriesMedidas(series);
  if (medidas.length === 0) return null;
  const desde = Number(medidas.reduce((m, s) => (s.desde < m ? s.desde : m), medidas[0].desde).slice(0, 4));
  const hasta = Number(medidas.reduce((m, s) => (s.hasta > m ? s.hasta : m), "").slice(0, 4));
  return {
    registros: sinRepetidas(medidas).reduce((t, s) => t + s.registros, 0),
    estaciones: new Set(medidas.map((s) => sitioDe(s.estacionId))).size,
    parametros: new Set(medidas.map((s) => `${s.estacionId.split(":")[0]}|${s.parametro}`)).size,
    desde,
    hasta,
  };
}
