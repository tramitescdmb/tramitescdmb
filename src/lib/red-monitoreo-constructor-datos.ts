import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { calcularIca, CATEGORIAS_ICA, categoriaIca, diasEntre, esRed, HORAS_MINIMAS, leerPeriodo, PARAMETROS, REDES, tieneIca, type ClavePeriodo, type Parametro, type Rango, type Red } from "@/lib/red-monitoreo";
import { esContinua } from "@/lib/red-monitoreo-analisis";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import {
  agrupacionValida,
  CALCULOS,
  emparejar,
  evaluarCruce,
  GRAFICAS,
  graficasPara,
  MAX_LINEAS,
  minimoPares,
  relacion,
  resumir,
  type Agrupacion,
  type Calculo,
  type Cruce,
  type EstacionCruce,
  type LadoCruce,
  type OpcionGrafica,
  type Par,
  type Relacion,
  type Resumen,
  type TipoGrafica,
  type Valor,
} from "@/lib/red-monitoreo-constructor";
import { catalogoRed, direccionRed, disponibilidad, ETIQUETA_CACHE, type Busqueda } from "@/lib/red-monitoreo-datos";
import { municipioEstacion, OFICIALES } from "@/lib/red-monitoreo-visor-datos";
import type { Categoria } from "@/lib/red-monitoreo-visor";

/** Primer y último día con dato válido de cada estación y parámetro dentro del periodo: así una serie interrumpida no se ofrece donde no midió. */
const conDatosEn = unstable_cache(
  async (desde: string, hasta: string) =>
    db.$queryRaw<{ clave: string; desde: string; hasta: string }[]>`
      SELECT "estacionId" || '|' || "parametro" AS clave, to_char(min("fecha"), 'YYYY-MM-DD') AS desde, to_char(max("fecha"), 'YYYY-MM-DD') AS hasta
      FROM "MonitoreoDato"
      WHERE "fecha" BETWEEN ${desde}::date AND ${hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY "estacionId", "parametro"`,
  ["red-monitoreo-con-datos"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

/** `detalle`: el nombre completo de los puntos de las corrientes, que en las gráficas van con su código. */
export type OpcionEstacion = { id: string; nombre: string; detalle: string | null; municipio: string | null; conDatos: boolean };
export type Dato = {
  red: Red;
  p: Parametro;
  redes: { red: Red; nombre: string; conDatos: boolean }[];
  parametros: { codigo: string; nombre: string; conDatos: boolean }[];
  /** Primer y último dato del parámetro, sin importar el periodo. */
  disponible: Rango | null;
  estaciones: OpcionEstacion[];
  /** Las marcadas por la persona; vacía son todas. */
  marcadas: string[];
  /** Las que entran: con datos en el periodo y marcadas, o todas las que tienen datos. */
  elegidas: EstacionCruce[];
};
export type Definicion = {
  limites: Rango;
  /** Meses con datos en alguna de las redes, «AAAA-MM». */
  meses: string[];
  rango: Rango;
  clave: ClavePeriodo | null;
  a: Dato;
  b: Dato | null;
  cruce: Cruce | null;
  continua: boolean;
  agrupar: Agrupacion;
  calculo: Calculo;
  separar: boolean;
  grafica: TipoGrafica;
  graficas: OpcionGrafica[];
  /** La misma definición como dirección: es lo que se guarda. */
  consulta: string;
};

const uno = (sp: Busqueda, k: string) => [sp[k]].flat()[0]?.trim() || undefined;

/** Lee lo elegido y corrige lo que no exista o no tenga sentido. Null si la red no tiene datos cargados. */
export async function leerDefinicion(sp: Busqueda): Promise<Definicion | null> {
  const { estaciones, series, meses } = await catalogoRed();
  // Los parámetros con la unidad por confirmar no se ofrecen.
  const publicos = PARAMETROS.filter((p) => p.unidad !== null);
  const visibles = new Set(publicos.map((p) => `${p.red}|${p.codigo}`));
  const propias = series.filter((s) => visibles.has(`${s.estacionId.split(":")[0]}|${s.parametro}`));
  const limites = disponibilidad(propias);
  if (!limites) return null;

  const { clave, ...pedido } = leerPeriodo({ periodo: uno(sp, "periodo"), desde: uno(sp, "desde"), hasta: uno(sp, "hasta") }, limites, "1");
  const dentro = (f: string) => (f < limites.desde ? limites.desde : f > limites.hasta ? limites.hasta : f);
  const rango = { desde: dentro(pedido.desde), hasta: dentro(pedido.hasta) };
  const periodos = new Map((await conDatosEn(rango.desde, rango.hasta)).map((f) => [f.clave, { desde: f.desde, hasta: f.hasta }]));
  const enPeriodo = new Set([...periodos.keys()].map((k) => `${k.split(":")[0]}|${k.split("|")[1]}`));
  const porId = new Map(estaciones.map((e) => [e.id, e]));

  const leerDato = (sufijo: "" | "2"): Dato => {
    const redes = (Object.keys(REDES) as Red[]).map((red) => ({ red, nombre: REDES[red].nombre, conDatos: publicos.some((p) => p.red === red && enPeriodo.has(`${red}|${p.codigo}`)) }));
    const pedida = uno(sp, `red${sufijo}`);
    const red: Red = esRed(pedida) ? pedida : (redes.find((r) => r.conDatos)?.red ?? "AIRE");
    const deLaRed = propias.filter((s) => s.estacionId.startsWith(`${red}:`));
    const conSerie = new Set(deLaRed.map((s) => s.parametro));
    const opciones = publicos.filter((p) => p.red === red && conSerie.has(p.codigo));
    const lista = opciones.length ? opciones : publicos.filter((p) => p.red === red);
    const conDatos = (p: Parametro) => enPeriodo.has(`${red}|${p.codigo}`);
    const p = lista.find((x) => x.codigo === uno(sp, `parametro${sufijo}`)) ?? lista.find(conDatos) ?? lista[0];
    const todas = deLaRed
      .filter((s) => s.parametro === p.codigo)
      .flatMap((s): OpcionEstacion[] => {
        const e = porId.get(s.estacionId);
        return e ? [{ id: e.id, nombre: nombreCorto(e), detalle: e.red === "MDC" ? e.nombre : null, municipio: municipioEstacion(e) ?? e.municipio, conDatos: periodos.has(`${e.id}|${p.codigo}`) }] : [];
      })
      .sort((x, y) => Number(y.conDatos) - Number(x.conDatos) || x.nombre.localeCompare(y.nombre, "es"));
    const pedidas = new Set([sp[`estacion${sufijo}`] ?? []].flat());
    const marcadas = todas.filter((e) => pedidas.has(e.id) && e.conDatos).map((e) => e.id);
    const entran = todas.filter((e) => e.conDatos && (marcadas.length === 0 || marcadas.includes(e.id)));
    return { red, p, redes, parametros: lista.map((x) => ({ codigo: x.codigo, nombre: x.nombre, conDatos: conDatos(x) })), disponible: disponibilidad(deLaRed.filter((s) => s.parametro === p.codigo)), estaciones: todas, marcadas, elegidas: entran.map(({ id, nombre, municipio }) => ({ id, nombre, municipio })) };
  };

  const a = leerDato("");
  const b = uno(sp, "red2") ? leerDato("2") : null;
  const ladoDe = (d: Dato): LadoCruce => ({ red: d.red, parametro: d.p.codigo, nombre: d.p.nombre, estaciones: d.elegidas });
  const cruce = b && evaluarCruce(ladoDe(a), ladoDe(b), periodos);
  const continua = esContinua(a.red, a.p.codigo) && (!b || esContinua(b.red, b.p.codigo));
  const pedida = agrupacionValida(uno(sp, "agrupar") ?? (b && !(continua && diasEntre(rango.desde, rango.hasta) <= 92) ? "mes" : undefined), rango, continua);
  // En un mismo municipio las estaciones no miden los mismos días: se comparan por mes o por año.
  const agrupar = cruce?.nivel === "ajuste" && pedida === "dia" ? "mes" : pedida;
  const calculo = CALCULOS.find((c) => c === uno(sp, "calculo")) ?? "usual";
  const separar = !b && uno(sp, "series") === "estaciones" && a.elegidas.length > 1 && a.elegidas.length <= MAX_LINEAS;
  const graficas = graficasPara({ cruce: b !== null, continua, categorias: categoriasDe(a.p) !== null, estaciones: a.elegidas.length, agrupar, rango });
  const sirve = (t: string | undefined) => graficas.find((g) => g.tipo === t && g.motivo === null)?.tipo;
  const grafica = sirve(uno(sp, "grafica")) ?? (b ? "dispersion" : "lineas");
  return {
    limites,
    meses: [...new Set(Object.values(meses).flat())].sort(),
    rango,
    clave,
    a,
    b,
    cruce,
    continua,
    agrupar,
    calculo,
    separar,
    grafica,
    graficas,
    consulta: direccionRed({
      ...(clave ? { periodo: clave } : rango),
      red: a.red,
      parametro: a.p.codigo,
      estacion: a.marcadas,
      ...(b && { red2: b.red, parametro2: b.p.codigo, estacion2: b.marcadas }),
      agrupar,
      calculo,
      series: separar ? "estaciones" : null,
      grafica,
    }),
  };
}

const FORMATO: Record<Agrupacion, string> = { dia: "YYYY-MM-DD", mes: "YYYY-MM", anio: "YYYY" };

async function valores(d: Dato, ids: string[], { rango, calculo }: Definicion, agrupar: Agrupacion): Promise<Valor[]> {
  const filas = await db.$queryRaw<Resumen[]>`
    SELECT "estacionId", to_char("fecha", ${FORMATO[agrupar]}) AS clave, avg("valor")::float8 AS promedio, sum("valor")::float8 AS suma,
      max("valor")::float8 AS maximo, min("valor")::float8 AS minimo, count(*)::int AS n
    FROM "MonitoreoDato"
    WHERE "parametro" = ${d.p.codigo} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date
      AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2 ORDER BY 2, 1`;
  return resumir(filas, d.p, esContinua(d.red, d.p.codigo), calculo);
}

export function categoriasDe(p: Parametro): { categorias: readonly Categoria[]; de: (v: number) => string | null } | null {
  if (tieneIca(p.codigo)) {
    return {
      categorias: CATEGORIAS_ICA,
      de: (v) => {
        const ica = calcularIca(p.codigo, v);
        return ica === null ? null : categoriaIca(ica).nombre;
      },
    };
  }
  const o = p.red === "MDC" && Object.hasOwn(OFICIALES, p.codigo) ? OFICIALES[p.codigo] : null;
  return o && { categorias: o.categorias, de: (v) => o.de(v).nombre };
}

export type Porcion = { etiqueta: string; valor: number; color: string };
export type Resultado =
  | { tipo: "uno"; valores: Valor[] }
  | { tipo: "torta"; porciones: Porcion[] }
  | { tipo: "cruce"; pares: Par[]; relacion: Relacion | null; muestreado: boolean }
  | { tipo: "sin-cruce"; motivo: string };

/** Los datos de la gráfica elegida. Lo usan la pantalla y su descarga. */
export async function consultarDefinicion(d: Definicion): Promise<Resultado> {
  if (d.b && d.cruce) {
    if (d.cruce.nivel === "no") return { tipo: "sin-cruce", motivo: d.cruce.motivo };
    const { sitios } = d.cruce;
    const [xs, ys] = await Promise.all([valores(d.a, sitios.flatMap((s) => s.a), d, d.agrupar), valores(d.b, sitios.flatMap((s) => s.b), d, d.agrupar)]);
    const pares = emparejar(sitios, xs, ys, d.calculo);
    const minimo = minimoPares(d.agrupar, d.continua);
    if (pares.length < minimo) {
      return { tipo: "sin-cruce", motivo: `Las mediciones coincidentes son insuficientes: ${pares.length}, y se necesitan ${minimo} o más. Amplíe el periodo, elija más estaciones o agrupe de otra forma.` };
    }
    return { tipo: "cruce", pares, relacion: relacion(pares, d.agrupar, d.continua), muestreado: !d.continua };
  }
  const ids = d.a.elegidas.map((e) => e.id);
  const cat = d.grafica === "torta" ? categoriasDe(d.a.p) : null;
  if (cat) {
    const filas = await db.$queryRaw<{ valor: number; n: number }[]>`
      SELECT "valor", count(*)::int AS n FROM "MonitoreoDato"
      WHERE "parametro" = ${d.a.p.codigo} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${d.rango.desde}::date AND ${d.rango.hasta}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1`;
    const cuenta = new Map<string, number>();
    for (const f of filas) {
      const c = cat.de(f.valor);
      if (c) cuenta.set(c, (cuenta.get(c) ?? 0) + f.n);
    }
    return { tipo: "torta", porciones: cat.categorias.map((c) => ({ etiqueta: c.nombre, valor: cuenta.get(c.nombre) ?? 0, color: c.fondo })) };
  }
  return { tipo: "uno", valores: await valores(d.a, ids, d, d.grafica === "calor" ? "mes" : d.agrupar) };
}

/** «PM2.5 y precipitación · Dispersión», para la lista de informes guardados. Null si la consulta guardada ya no se entiende. */
export function describirConsulta(consulta: string): string | null {
  const q = new URLSearchParams(consulta);
  const nombre = (s: string) => PARAMETROS.find((p) => p.red === q.get(`red${s}`) && p.codigo === q.get(`parametro${s}`))?.nombre;
  const a = nombre("");
  const grafica = GRAFICAS[(q.get("grafica") ?? "") as TipoGrafica];
  if (!a || !grafica) return null;
  const b = nombre("2");
  return `${b ? `${a} con ${b}` : a} · ${grafica}`;
}
