import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { diasEntre, HORAS_MINIMAS, PARAMETROS, parametroDe, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import { esContinua } from "@/lib/red-monitoreo-analisis";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { sitioDe } from "@/lib/red-monitoreo-constructor";
import { categoriasDe } from "@/lib/red-monitoreo-constructor-datos";
import { catalogoRed, disponibilidad, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import type { Conjunto, Fila } from "@/lib/red-monitoreo-panel";
import { municipioEstacion } from "@/lib/red-monitoreo-visor-datos";

/** Los datos diarios de un tablero solo se piden de un mes a la vez. */
export const MAX_DIAS_DETALLE = 31;

/** Lo que la pantalla necesita de un parámetro para armar una pieza. */
export type ParametroPanel = Pick<Parametro, "codigo" | "red" | "nombre" | "unidad" | "acumulado" | "limite" | "limiteAnual" | "max" | "mejor"> & { continua: boolean; categorias: boolean; disponible: Rango; /** Todas las que alguna vez lo midieron. */ estaciones: { id: string; nombre: string; municipio: string | null }[] };

/** Los parámetros con la unidad por confirmar o sin datos no se ofrecen. */
export async function catalogoPanel(): Promise<{ parametros: ParametroPanel[]; limites: Rango | null; meses: string[] }> {
  const { estaciones, series, meses } = await catalogoRed();
  const porId = new Map(estaciones.map((e) => [e.id, e]));
  const parametros = PARAMETROS.flatMap((p): ParametroPanel[] => {
    const suyas = series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${p.red}:`));
    const disponible = p.unidad === null ? null : disponibilidad(suyas);
    const sitios = new Map(suyas.flatMap((s) => {
      const e = porId.get(s.estacionId);
      return e ? [[sitioDe(e.id), { id: sitioDe(e.id), nombre: nombreCorto(e), municipio: municipioEstacion(e) ?? e.municipio }] as const] : [];
    }));
    const { codigo, red, nombre, unidad, acumulado, limite, limiteAnual, max, mejor } = p;
    return disponible ? [{ codigo, red, nombre, unidad, acumulado, limite, limiteAnual, max, mejor, continua: esContinua(red, codigo), categorias: categoriasDe(p) !== null, disponible, estaciones: [...sitios.values()] }] : [];
  });
  const total = parametros.map((p) => p.disponible);
  return {
    parametros,
    limites: total.length ? total.reduce((a, b) => ({ desde: a.desde < b.desde ? a.desde : b.desde, hasta: a.hasta > b.hasta ? a.hasta : b.hasta })) : null,
    meses: [...new Set(Object.values(meses).flat())].sort(),
  };
}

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
  const p = parametroDe(red, codigo);
  if (!p || p.unidad === null || (porDia && diasEntre(desde, hasta) > MAX_DIAS_DETALLE)) return null;
  const categorias = conCategorias ? categoriasDe(p) : null;
  const [filas, porCategoria, { estaciones }] = await Promise.all([resumenes(red, codigo, desde, hasta, porDia), categorias && !porDia ? cuentas(red, codigo, desde, hasta) : null, catalogoRed()]);
  const conDatos = new Set(filas.map((f) => f.estacionId));
  const deLaRed = estaciones.filter((e) => conDatos.has(e.id));
  const indice = new Map(deLaRed.map((e, i) => [e.id, i]));
  return {
    estaciones: deLaRed.map((e) => ({ id: e.id, nombre: nombreCorto(e), municipio: municipioEstacion(e) ?? e.municipio, lat: e.latitud, lon: e.longitud })),
    filas: filas.flatMap(({ estacionId, ...f }): Fila[] => {
      const e = indice.get(estacionId);
      return e === undefined ? [] : [{ e, ...f, ...(porCategoria && { cuentas: porCategoria[`${estacionId}|${f.clave}`] }) }];
    }),
    categorias: categorias && categorias.categorias.map(({ nombre, fondo }) => ({ nombre, fondo })),
  };
}
