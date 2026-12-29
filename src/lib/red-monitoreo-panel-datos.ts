import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { diasEntre, HORAS_MINIMAS, PARAMETROS, parametroDe, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import { PARAMETROS_CARGA, type ParametroCarga } from "@/lib/red-monitoreo-cargas";
import { esContinua } from "@/lib/red-monitoreo-analisis";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { sitioDe } from "@/lib/red-monitoreo-constructor";
import { categoriasDe } from "@/lib/red-monitoreo-constructor-datos";
import { catalogoRed, disponibilidad, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import type { Conjunto, Fila } from "@/lib/red-monitoreo-panel";
import { CATEGORIAS_CARGA, contaminanteDe, filasCarga, NOTA_CARGA, PARAMETROS_PANEL_CARGA, type DatoCarga } from "@/lib/red-monitoreo-panel-carga";
import { codigoPunto, corrienteDe, CUMPLE, cumplimiento, NO_CUMPLE, tramoDe, UNIDADES } from "@/lib/red-monitoreo-rios";
import { MUNICIPIOS_JURISDICCION_CDMB } from "@/lib/municipios";
import { deNombre } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, incendiosHasta } from "@/lib/red-monitoreo-incendios";
import { conjuntoIncendios, conjuntoLluvia, estacionesMunicipales, INCENDIOS, LLUVIA_SATELITE, MUNICIPALES, municipalDe, type ParametroMunicipal } from "@/lib/red-monitoreo-panel-municipal";
import { lluviaPorMes, PRIMER_MES, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { municipioEstacion, OFICIALES } from "@/lib/red-monitoreo-visor-datos";

/** Un código de punto no dice nada solo: sale con su corriente. */
const nombrePanel = (e: Parameters<typeof nombreCorto>[0]) => {
  const corto = nombreCorto(e);
  return e.red === "MDC" && corto === codigoPunto(e.codigo) ? `${corto}, ${corrienteDe(corto).nombre.replace(/^./, (x) => x.toLowerCase())}` : corto;
};

/** Los datos diarios de un tablero solo se piden de un mes a la vez. */
export const MAX_DIAS_DETALLE = 31;

/** Lo que la pantalla necesita de un parámetro para armar una pieza. */
export type ParametroPanel = Pick<Parametro, "codigo" | "red" | "nombre" | "unidad" | "acumulado" | "limite" | "limiteAnual" | "max" | "mejor"> & { continua: boolean; categorias: boolean; /** Explicación que acompaña a cada gráfica. */ nota?: string; /** Título de sus categorías, si no son un índice oficial. */ clases?: string; /** Sus datos son de municipios, no de estaciones. */ porMunicipio?: true; sumaLugares?: true; soloMes?: true; disponible: Rango; /** Todas las que alguna vez lo midieron. */ estaciones: { id: string; nombre: string; municipio: string | null }[] };

/** Parámetros del agua con objetivo de calidad por tramo del río y sin categorías propias. */
const CON_OBJETIVO = new Set(Object.values(UNIDADES).flatMap((u) => Object.values(u.tramos).flatMap((t) => Object.keys(t.objetivos))));
const conObjetivo = (p: Pick<Parametro, "red" | "codigo">) => p.red === "MDC" && CON_OBJETIVO.has(p.codigo) && !Object.hasOwn(OFICIALES, p.codigo);

const hoyBogota = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

/** Incendios y lluvia por satélite, para los 13 municipios. */
async function municipales(): Promise<ParametroPanel[]> {
  const [i, ultimos] = await Promise.all([incendiosHasta(hoyBogota()), ultimosMeses()]);
  const rangos: Record<string, Rango> = { [INCENDIOS.codigo]: { desde: ARCHIVO.desde, hasta: i.reciente?.hasta ?? ARCHIVO.hasta }, [LLUVIA_SATELITE.codigo]: { desde: `${PRIMER_MES}-01`, hasta: `${ultimos.lluvia}-28` } };
  return MUNICIPALES.map(({ codigo, red, nombre, unidad, acumulado, max, mejor, nota, sumaLugares, soloMes }) => ({ codigo, red, nombre, unidad, acumulado, max, mejor, nota, sumaLugares, soloMes, porMunicipio: true, continua: true, categorias: false, disponible: rangos[codigo], estaciones: estacionesMunicipales(red, MUNICIPIOS_JURISDICCION_CDMB) }));
}

async function conjuntoMunicipal(p: ParametroMunicipal, { desde, hasta }: Rango, porDia: boolean): Promise<Conjunto | null> {
  if (p === INCENDIOS) return conjuntoIncendios(await incendiosHasta(hoyBogota()), MUNICIPIOS_JURISDICCION_CDMB, { desde: desde < ARCHIVO.desde ? ARCHIVO.desde : desde, hasta }, porDia);
  if (porDia) return null;
  const ultimo = (await ultimosMeses()).lluvia;
  const [a, b] = [desde.slice(0, 7) < PRIMER_MES ? PRIMER_MES : desde.slice(0, 7), hasta.slice(0, 7) > ultimo ? ultimo : hasta.slice(0, 7)];
  const meses = a <= b ? await lluviaPorMes(a, b) : [];
  return meses && conjuntoLluvia(meses, MUNICIPIOS_JURISDICCION_CDMB);
}

/** Muestras que cumplen y que no cumplen el objetivo de calidad de su tramo, con la misma regla de Cumplimiento normativo. */
const cuentasObjetivo = unstable_cache(
  async (parametro: string, desde: string, hasta: string): Promise<Record<string, number[]>> => {
    const filas = await db.$queryRaw<{ clave: string; codigo: string; valor: number; menorQue: boolean }[]>`
      SELECT d."estacionId" || '|' || to_char(d."fecha", 'YYYY-MM') AS clave, e."codigo", d."valor", d."menorQue"
      FROM "MonitoreoDato" d JOIN "MonitoreoEstacion" e ON e."id" = d."estacionId"
      WHERE d."parametro" = ${parametro} AND d."estacionId" LIKE 'MDC:%' AND d."fecha" BETWEEN ${desde}::date AND ${hasta}::date`;
    return Object.fromEntries([...Map.groupBy(filas, (f) => f.clave)].flatMap(([clave, ms]) => {
      const objetivo = tramoDe(codigoPunto(ms[0].codigo))?.objetivos[parametro];
      if (!objetivo) return [];
      const r = cumplimiento(ms, objetivo);
      return [[clave, [r.cumplen, r.total - r.cumplen]]];
    }));
  },
  ["red-monitoreo-panel-objetivos"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Los parámetros con la unidad por confirmar o sin datos no se ofrecen. */
export async function catalogoPanel(): Promise<{ parametros: ParametroPanel[]; limites: Rango | null; meses: string[] }> {
  const [{ estaciones, series: medidas, meses }, cargas] = await Promise.all([catalogoRed(), seriesCarga()]);
  const series = [...medidas, ...cargas];
  const porId = new Map(estaciones.map((e) => [e.id, e]));
  const parametros = [...PARAMETROS, ...PARAMETROS_PANEL_CARGA].flatMap((p): ParametroPanel[] => {
    const suyas = series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${p.red}:`));
    const disponible = p.unidad === null ? null : disponibilidad(suyas);
    const sitios = new Map(suyas.flatMap((s) => {
      const e = porId.get(s.estacionId);
      return e ? [[sitioDe(e.id), { id: sitioDe(e.id), nombre: nombrePanel(e), municipio: municipioEstacion(e) ?? e.municipio }] as const] : [];
    }));
    const esCarga = contaminanteDe(p.red, p.codigo) !== null;
    const { codigo, red, nombre, unidad, acumulado, limite, limiteAnual, max, mejor } = p;
    return disponible ? [{ codigo, red, nombre, unidad, acumulado, limite, limiteAnual, max, mejor, continua: esContinua(red, codigo), categorias: esCarga || conObjetivo(p) || categoriasDe(p) !== null, ...(esCarga && { nota: NOTA_CARGA, clases: `Muestras frente a la carga máxima de ${nombre.replace("Carga contaminante de ", "")}` }), ...(conObjetivo(p) && { clases: `Cumplimiento del objetivo de calidad: ${deNombre(p)}` }), disponible, estaciones: [...sitios.values()] }] : [];
  });
  // Las fechas las fijan las mediciones de la CDMB: así los informes guardados conservan su periodo.
  const total = parametros.map((p) => p.disponible);
  parametros.push(...(await municipales()));
  return {
    parametros,
    limites: total.length ? total.reduce((a, b) => ({ desde: a.desde < b.desde ? a.desde : b.desde, hasta: a.hasta > b.hasta ? a.hasta : b.hasta })) : null,
    meses: [...new Set(Object.values(meses).flat())].sort(),
  };
}

/** Desde y hasta cuándo tiene cada punto muestras con caudal y contaminante a la vez. */
const seriesCarga = unstable_cache(
  () => db.$queryRaw<{ estacionId: string; parametro: string; desde: string; hasta: string; registros: number }[]>`
    SELECT c."estacionId", 'CARGA_' || c."parametro" AS parametro, to_char(min(c."fecha"), 'YYYY-MM-DD') AS desde, to_char(max(c."fecha"), 'YYYY-MM-DD') AS hasta, count(*)::int AS registros
    FROM "MonitoreoDato" c JOIN "MonitoreoDato" q ON q."estacionId" = c."estacionId" AND q."fecha" = c."fecha" AND q."parametro" = 'CAUDAL' AND q."valor" > 0
    WHERE c."parametro" = ANY(${[...PARAMETROS_CARGA]}) AND c."estacionId" LIKE 'MDC:%'
    GROUP BY 1, 2`,
  ["red-monitoreo-panel-series-carga"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

const cargas = unstable_cache(
  async (contaminante: ParametroCarga, desde: string, hasta: string, porDia: boolean) =>
    filasCarga(
      await db.$queryRaw<DatoCarga[]>`
        SELECT d."estacionId", e."codigo", d."parametro", to_char(d."fecha", 'YYYY-MM-DD') AS fecha, d."valor", d."menorQue"
        FROM "MonitoreoDato" d JOIN "MonitoreoEstacion" e ON e."id" = d."estacionId"
        WHERE d."parametro" IN ('CAUDAL', ${contaminante}) AND d."estacionId" LIKE 'MDC:%' AND d."fecha" BETWEEN ${desde}::date AND ${hasta}::date`,
      contaminante,
      porDia,
    ),
  ["red-monitoreo-panel-cargas"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

const resumenes = unstable_cache(
  async (red: Red, parametro: string, desde: string, hasta: string, porDia: boolean) => {
    const formato = porDia ? "YYYY-MM-DD" : "YYYY-MM";
    // Sin límite en la norma no hay valor que lo pase.
    const limite = parametroDe(red, parametro)?.limite?.valor ?? null;
    return db.$queryRaw<{ estacionId: string; clave: string; suma: number; n: number; max: number; min: number; sobre: number }[]>`
      SELECT "estacionId", to_char("fecha", ${formato}) AS clave, sum("valor")::float8 AS suma, count(*)::int AS n, max("valor")::float8 AS max, min("valor")::float8 AS min,
        (count(*) FILTER (WHERE "valor" > ${limite}::float8))::int AS sobre
      FROM "MonitoreoDato"
      WHERE "parametro" = ${parametro} AND "estacionId" LIKE ${`${red}:%`} AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1, 2 ORDER BY 2, 1`;
  },
  ["red-monitoreo-panel"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Datos en cada categoría oficial, por estación y mes. La categoría la da la misma función de las demás pantallas. */
const cuentas = unstable_cache(
  async (red: Red, parametro: string, desde: string, hasta: string): Promise<Record<string, number[]>> => {
    const c = categoriasDe(parametroDe(red, parametro)!);
    if (!c) return {};
    const filas = await db.$queryRaw<{ clave: string; valor: number; n: number }[]>`
      SELECT "estacionId" || '|' || to_char("fecha", 'YYYY-MM') AS clave, "valor", count(*)::int AS n
      FROM "MonitoreoDato"
      WHERE "parametro" = ${parametro} AND "estacionId" LIKE ${`${red}:%`} AND "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1, 2`;
    const orden = new Map(c.categorias.map((x, i) => [x.nombre, i]));
    const salida: Record<string, number[]> = {};
    for (const f of filas) {
      const i = orden.get(c.de(f.valor) ?? "");
      if (i !== undefined) (salida[f.clave] ??= c.categorias.map(() => 0))[i] += f.n;
    }
    return salida;
  },
  ["red-monitoreo-panel-categorias"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** Un parámetro resumido por estación y mes, o por día si se pide un solo mes. Null si no se puede consultar. */
export async function consultarConjunto(red: Red, codigo: string, { desde, hasta }: Rango, porDia: boolean, conCategorias: boolean): Promise<Conjunto | null> {
  const municipal = municipalDe(red, codigo);
  if (municipal) return porDia && diasEntre(desde, hasta) > MAX_DIAS_DETALLE ? null : conjuntoMunicipal(municipal, { desde, hasta }, porDia);
  const contaminante = contaminanteDe(red, codigo);
  const p = contaminante ? PARAMETROS_PANEL_CARGA.find((x) => x.codigo === codigo) : parametroDe(red, codigo);
  if (!p || p.unidad === null || (porDia && diasEntre(desde, hasta) > MAX_DIAS_DETALLE)) return null;
  const categorias = !conCategorias ? null : contaminante ? { categorias: CATEGORIAS_CARGA } : conObjetivo(p) ? { categorias: [CUMPLE, NO_CUMPLE] } : categoriasDe(p);
  const [filas, porCategoria, { estaciones }] = await Promise.all([contaminante ? cargas(contaminante, desde, hasta, porDia) : resumenes(red, codigo, desde, hasta, porDia), categorias && !porDia && !contaminante ? (conObjetivo(p) ? cuentasObjetivo(codigo, desde, hasta) : cuentas(red, codigo, desde, hasta)) : null, catalogoRed()]);
  const conDatos = new Set(filas.map((f) => f.estacionId));
  const deLaRed = estaciones.filter((e) => conDatos.has(e.id));
  const indice = new Map(deLaRed.map((e, i) => [e.id, i]));
  return {
    estaciones: deLaRed.map((e) => ({ id: e.id, nombre: nombrePanel(e), municipio: municipioEstacion(e) ?? e.municipio, lat: e.latitud, lon: e.longitud })),
    filas: filas.flatMap(({ estacionId, ...f }): Fila[] => {
      const e = indice.get(estacionId);
      return e === undefined ? [] : [{ e, ...f, ...(porCategoria && { cuentas: porCategoria[`${estacionId}|${f.clave}`] }) }];
    }),
    categorias: categorias && categorias.categorias.map(({ nombre, fondo }) => ({ nombre, fondo })),
  };
}
