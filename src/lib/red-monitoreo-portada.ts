import { unstable_cache } from "next/cache";
import { calcularIca, categoriaIca, sumarDias, type Red } from "@/lib/red-monitoreo";
import { tableroAgua, tableroAire, tableroLluvia } from "@/lib/red-monitoreo-analisis";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, MESES, textoIca7 } from "@/lib/red-monitoreo-estadistica";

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
