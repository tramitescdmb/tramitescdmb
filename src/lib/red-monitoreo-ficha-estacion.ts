import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { calcularIca, categoriaIca, HORAS_MINIMAS, parametroDe, sumarDias, type Parametro, type Red } from "@/lib/red-monitoreo";
import { catalogoRed, ETIQUETA_CACHE, seriesDeEstacion, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { medida } from "@/lib/red-monitoreo-comentarios";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import { textoFosforo } from "@/lib/red-monitoreo-ico";
import { citaActo } from "@/lib/red-monitoreo-normas";
import { codigoPunto, corrienteDe, cumple, CUMPLE, NO_CUMPLE, textoObjetivo, tramoDe } from "@/lib/red-monitoreo-rios";
import { COLOR_LLUVIA, COLOR_SERIE, type Categoria, type PuntoVisor } from "@/lib/red-monitoreo-visor";
import { mesCorto, municipioEstacion, OFICIALES, series } from "@/lib/red-monitoreo-visor-datos";

/** Lo que se muestra de cada red al tocar una estación. Los demás parámetros están en Consulta de datos. */
const PRINCIPALES: Record<Red, string[]> = {
  AIRE: ["PM25", "PM10", "O38H", "SO21H", "NO21H", "CO8H", "TEMP", "HUMR", "PRECIP"],
  MDC: ["ICA7", "ICOMI", "ICOMO", "ICOSUS", "OD", "DBO5", "DQO", "PH", "SOLIDOSSUSPENDIDOS", "COLIFORMESFECALES", "NITRATOS", "FOSFOROTOTAL"],
  RHC: ["PRECIPITACION", "TEMPERATURA", "HUMEDAD", "CAUDAL", "NIVEL"],
};
const DIAS_LLUVIA = 30;
const VALORES_SERIE = 12;

export type UltimoValor = { parametro: string; fecha: string; valor: number; menorQue: boolean; /** Total y días con dato de los últimos 30 días; solo en lo acumulado. */ total: number; dias: number };
export type FilaFicha = { codigo: string; nombre: string; valor: string; nota: string | null; fecha: string; categoria: Pick<Categoria, "fondo" | "texto"> | null };
export type FichaEstacion = {
  nombre: string;
  lugar: [string, string][];
  /** Fecha del dato más reciente de las filas. */
  fecha: string | null;
  filas: FilaFicha[];
  registro: string;
  serie: PuntoVisor["serie"];
  tituloSerie: string;
};

/** «Oxígeno disuelto», «PM10», «ICA7», «DBO5»: la sigla cuando el nombre la trae. */
export const rotuloCorto = (p: Parametro) => p.nombre.match(/^Material particulado (.+)$/)?.[1] ?? p.nombre.match(/^(ICA7|ICO[A-Z]+),/)?.[1] ?? p.nombre.match(/\((DBO5|DQO)\)$/)?.[1] ?? p.nombre;

/** El último dato de un parámetro, con su categoría oficial o con el objetivo del tramo. */
export function filaDe(estacion: Pick<EstacionRed, "red" | "codigo">, p: Parametro, u: UltimoValor): FilaFicha {
  const fila = { codigo: p.codigo, nombre: rotuloCorto(p), fecha: u.fecha };
  if (p.acumulado) return { ...fila, nombre: `${p.nombre}, ${DIAS_LLUVIA} días`, valor: medida(p, u.total), nota: `${plural(u.dias, "día", "días")} con dato`, categoria: null };
  const texto = p.codigo === "FOSFOROTOTAL" ? `${textoFosforo(u.valor)} ${p.unidad}` : p.codigo.startsWith("ICO") ? medida({ codigo: "ICA7", unidad: null }, u.valor) : medida({ ...p, unidad: p.codigo === "PH" ? null : p.unidad }, u.valor);
  const valor = `${u.menorQue ? "< " : ""}${texto}`;
  if (p.red === "AIRE") {
    const ica = calcularIca(p.codigo, u.valor);
    if (ica === null) return { ...fila, valor, nota: null, categoria: null };
    const categoria = categoriaIca(ica);
    return { ...fila, valor, nota: `ICA del aire ${ica}, ${categoria.nombre}`, categoria };
  }
  const oficial = OFICIALES[p.codigo];
  if (oficial) {
    const categoria = oficial.de(u.valor);
    return { ...fila, valor, nota: categoria.nombre, categoria };
  }
  const objetivo = p.red === "MDC" ? tramoDe(codigoPunto(estacion.codigo))?.objetivos[p.codigo] : undefined;
  if (!objetivo) return { ...fila, valor, nota: null, categoria: null };
  // Bajo el límite del método no se sabe si cumple cuando ese límite supera el objetivo.
  if (u.menorQue && objetivo.max !== undefined && u.valor > objetivo.max) return { ...fila, valor, nota: `Objetivo ${textoObjetivo(objetivo)}`, categoria: null };
  const categoria = cumple(u.valor, objetivo) ? CUMPLE : NO_CUMPLE;
  return { ...fila, valor, nota: `${categoria.nombre} (${textoObjetivo(objetivo)})`, categoria };
}

function lugarDe(e: EstacionRed): [string, string][] {
  const codigo = codigoPunto(e.codigo);
  const tramo = e.red === "MDC" ? tramoDe(codigo) : null;
  const grados = (n: number) => n.toLocaleString("es-CO", { minimumFractionDigits: 5, maximumFractionDigits: 5 }).replace("-", "−");
  const municipio = municipioEstacion(e) ?? e.municipio;
  return [
    ...(municipio ? ([["Municipio", municipio]] as [string, string][]) : []),
    ...(e.nombre.includes(codigo) ? [] : ([["Código", e.codigo]] as [string, string][])),
    ...(e.red === "MDC" ? ([["Corriente", corrienteDe(codigo).nombre]] as [string, string][]) : []),
    ...(tramo
      ? ([
          ["Tramo y uso", `${tramo.clave}, ${tramo.uso.toLowerCase()}`],
          ["Objetivos", citaActo(tramo.norma)],
        ] as [string, string][])
      : []),
    ...(e.latitud !== null && e.longitud !== null ? ([["Latitud y longitud", `${grados(e.latitud)}; ${grados(e.longitud)}`]] as [string, string][]) : []),
  ];
}

/** Los últimos valores de un parámetro: cada muestra en el agua y cada mes con el 75 % de los días en lo demás. */
async function serieDe(p: Parametro, id: string, rango: { desde: string; hasta: string }): Promise<Pick<FichaEstacion, "serie" | "tituloSerie">> {
  const oficial = OFICIALES[p.codigo];
  if (p.red === "MDC") {
    const muestras = await db.monitoreoDato.findMany({ where: { estacionId: id, parametro: p.codigo }, orderBy: { fecha: "desc" }, take: VALORES_SERIE, select: { fecha: true, valor: true, menorQue: true } });
    return {
      serie: muestras.reverse().map((m) => ({ etiqueta: `${fechaTexto(m.fecha.toISOString())}: ${m.menorQue ? "< " : ""}${medida(p, m.valor)}`, valor: m.valor, color: oficial?.de(m.valor).fondo ?? COLOR_SERIE.MDC })),
      tituloSerie: `${rotuloCorto(p)}, últimas muestras`,
    };
  }
  // Con menos de un año pedido, la serie sale por día: se pide siempre más.
  const meses = (await series(p.codigo, [id], { desde: rango.desde < sumarDias(rango.hasta, -400) ? rango.desde : sumarDias(rango.hasta, -400), hasta: rango.hasta }, p.acumulado ? "suma" : "media")).get(id) ?? [];
  const color = (v: number) => {
    const ica = p.red === "AIRE" ? calcularIca(p.codigo, v) : null;
    return ica !== null ? categoriaIca(ica).fondo : p.acumulado ? COLOR_LLUVIA : COLOR_SERIE.RHC;
  };
  return {
    serie: meses.slice(-VALORES_SERIE).map((m) => ({ etiqueta: `${mesCorto(m.tramo)}: ${medida(p, m.valor)}`, valor: m.valor, color: color(m.valor) })),
    tituloSerie: `${rotuloCorto(p)}, ${p.acumulado ? "total" : "media"} mensual`,
  };
}

/** Datos de una estación para los mapas. `parametro` es el que se está consultando: va de primero y es el de la gráfica. */
export const consultarFicha = unstable_cache(
  async (id: string, parametro: string | null, esAdmin: boolean): Promise<FichaEstacion | null> => {
    const catalogo = await catalogoRed();
    const e = catalogo.estaciones.find((x) => x.id === id);
    if (!e) return null;
    const propias = seriesDeEstacion(catalogo.series, e, esAdmin);
    const codigos = [...new Set([...(parametro ? [parametro] : []), ...PRINCIPALES[e.red]])].filter((c) => propias.some((s) => s.parametro === c));
    const ultimos = codigos.length
      ? await db.$queryRaw<UltimoValor[]>`
          SELECT p.parametro, to_char(u."fecha", 'YYYY-MM-DD') AS fecha, u."valor"::float8 AS valor, u."menorQue", t.total, t.dias
          FROM unnest(${codigos}::text[]) AS p(parametro)
          CROSS JOIN LATERAL (
            SELECT "fecha", "valor", "menorQue" FROM "MonitoreoDato"
            WHERE "estacionId" = ${id} AND "parametro" = p.parametro AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
            ORDER BY "fecha" DESC LIMIT 1) u
          CROSS JOIN LATERAL (
            SELECT sum("valor")::float8 AS total, count(*)::int AS dias FROM "MonitoreoDato"
            WHERE "estacionId" = ${id} AND "parametro" = p.parametro AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS}) AND "fecha" > u."fecha" - ${DIAS_LLUVIA}::int AND "fecha" <= u."fecha") t`
      : [];
    const porParametro = new Map(ultimos.map((u) => [u.parametro, u]));
    const filas = codigos.flatMap((c) => (porParametro.has(c) ? [filaDe(e, parametroDe(e.red, c)!, porParametro.get(c)!)] : []));
    const enGrafica = propias.find((s) => s.parametro === filas[0]?.codigo);
    const registros = propias.reduce((s, x) => s + x.registros, 0);
    return {
      nombre: e.nombre,
      lugar: lugarDe(e),
      fecha: filas.reduce<string | null>((m, f) => (m === null || f.fecha > m ? f.fecha : m), null),
      filas,
      registro: propias.length ? `${plural(registros, "dato", "datos")} de ${plural(propias.length, "parámetro", "parámetros")}, ${intervalo(propias.reduce((m, s) => (s.desde < m ? s.desde : m), propias[0].desde), propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), propias[0].hasta))}` : "Sin datos",
      ...(enGrafica ? await serieDe(enGrafica.definicion, id, enGrafica) : { serie: [], tituloSerie: "" }),
    };
  },
  ["red-monitoreo-ficha-estacion-2"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);
