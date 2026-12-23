import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { calcularIca, CATEGORIAS_ICA, categoriaIca, diasEntre, FRACCION_MES, HORAS_MINIMAS, leerPeriodo, MAX_DIAS_DIARIO, parametroDe, PARAMETROS, sumarDias, tieneIca, type Parametro, type Periodo, type Rango, type Red } from "@/lib/red-monitoreo";
import { tableroAire } from "@/lib/red-monitoreo-analisis";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { catalogoRed, disponibilidad, type Busqueda, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, mediana, MESES, numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { codigoPunto, CORRIENTES } from "@/lib/red-monitoreo-rios";
import { ESTADOS_ICOTRO, estadoIcotro, gradoIco, GRADOS_ICO } from "@/lib/red-monitoreo-ico";
import { esAutomatica, COLOR_LLUVIA, COLOR_SERIE, escalaDe, tramosDeRio, type Categoria, type Limite, type PuntoVisor, type TramoRio } from "@/lib/red-monitoreo-visor";
import { distanciaM, puntoEnPoligono } from "@/lib/negocios-verdes-medir";

type Par = [number, number];
type Geo = { features: { properties: { nombre?: string }; geometry: { type: string; coordinates: unknown } }[] };
const leer = (archivo: string): Geo => JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", archivo), "utf8"));
const latLon = (linea: unknown) => (linea as Par[]).map(([lon, lat]): Par => [lat, lon]);
const normal = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let base: { limites: Limite[]; rios: Map<string, Par[][]> } | null = null;

function geografia() {
  if (base) return base;
  const limites = leer("municipios_cdmb.geojson").features.map((f) => ({
    nombre: f.properties.nombre!,
    anillos: f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as unknown[][]).map((p) => latLon(p[0])) : [latLon((f.geometry.coordinates as unknown[])[0])],
  }));
  const rios = new Map<string, Par[][]>();
  for (const f of leer("hidrografia_cdmb.geojson").features) {
    if (f.geometry.type !== "LineString" || !f.properties.nombre) continue;
    const clave = normal(f.properties.nombre);
    rios.set(clave, [...(rios.get(clave) ?? []), latLon(f.geometry.coordinates)]);
  }
  return (base = { limites, rios });
}

/** Un punto sobre un río que sirve de límite puede quedar unos metros por fuera del polígono. */
const TOLERANCIA = 2000;

/** Municipio de la jurisdicción donde está el punto; null si queda por fuera de los 13. */
export function municipioDe(lat: number, lon: number): string | null {
  const { limites } = geografia();
  const dentro = limites.find((l) => l.anillos.some((a) => puntoEnPoligono([lat, lon], a)));
  if (dentro) return dentro.nombre;
  const cercano = limites.map((l) => ({ nombre: l.nombre, d: Math.min(...l.anillos.flat().map((v) => distanciaM(v, [lat, lon]))) })).sort((a, b) => a.d - b.d)[0];
  return cercano.d <= TOLERANCIA ? cercano.nombre : null;
}

/** Municipio de la estación por sus coordenadas; vacío sin coordenadas o por fuera de la jurisdicción. */
export const municipioEstacion = (e: EstacionRed) => (e.latitud === null || e.longitud === null ? null : municipioDe(e.latitud, e.longitud));

/** El trazo del IDEAM llama «Río Playón» al Playonero. */
const EN_HIDROGRAFIA: Record<string, string> = { "rio playonero": "rio playon" };

function tramosConPuntos(puntos: PuntoVisor[]): TramoRio[] {
  const { rios } = geografia();
  const porCodigo = new Map(puntos.filter((p) => p.red === "MDC").map((p) => [codigoPunto(p.codigo), p]));
  return CORRIENTES.flatMap((c) => {
    const clave = normal(c.nombre);
    const lineas = rios.get(EN_HIDROGRAFIA[clave] ?? clave);
    return lineas ? tramosDeRio(c.nombre, lineas, c.puntos.flatMap((codigo) => porCodigo.get(codigo) ?? [])) : [];
  });
}

const VALORES_SERIE = 24;
type FilaSerie = { estacionId: string; tramo: string; valor: number };

/** Últimos valores de cada estación: por día en periodos cortos y por mes en los largos, solo con meses que tengan el 75 % de los días. */
export async function series(parametro: string, ids: string[], { desde, hasta }: Rango, modo: "media" | "suma"): Promise<Map<string, FilaSerie[]>> {
  const diario = diasEntre(desde, hasta) <= MAX_DIAS_DIARIO;
  // No hace falta leer cuarenta años para dibujar los últimos 24 valores.
  const corte = sumarDias(hasta, diario ? -VALORES_SERIE : -Math.round((VALORES_SERIE + 1) * 30.5));
  const filas = await db.$queryRaw<FilaSerie[]>`
    SELECT "estacionId", to_char("fecha", ${diario ? "YYYY-MM-DD" : "YYYY-MM"}) AS tramo, (CASE WHEN ${modo} = 'suma' THEN sum("valor") ELSE avg("valor") END)::float8 AS valor
    FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[]) AND "fecha" BETWEEN ${corte > desde ? corte : desde}::date AND ${hasta}::date
      AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2 HAVING count(*) >= ${diario ? 1 : Math.floor(31 * FRACCION_MES)} ORDER BY 1, 2`;
  return Map.groupBy(filas, (f) => f.estacionId);
}

/** Categoría oficial de un dato del agua; null si no la tiene. */
export const OFICIALES: Record<string, { categorias: readonly Categoria[]; de: (v: number) => Categoria }> = {
  ICA7: { categorias: CATEGORIAS_AGUA, de: (v) => CATEGORIAS_AGUA[categoriaAgua(v)] },
  ...Object.fromEntries(["ICOMI", "ICOMO", "ICOSUS"].map((c) => [c, { categorias: GRADOS_ICO, de: gradoIco }])),
  FOSFOROTOTAL: { categorias: ESTADOS_ICOTRO.map((e) => ({ ...e, nombre: `${e.nombre} (ICOTRO)` })), de: (v) => ({ ...estadoIcotro(v), nombre: `${estadoIcotro(v).nombre} (ICOTRO)` }) },
};

/** Los caudales se aforan algunas veces al año: no se les exige un número de días. */
const AFORO = (p: Parametro) => p.codigo === "CAUDAL";
/** «pH», «Oxígeno disuelto, mg O₂/L»; de los índices, solo la sigla. */
const rotulo = (p: Parametro) => (p.unidad && p.nombre.startsWith(p.unidad) ? p.unidad : p.unidad && p.codigo !== "PH" ? `${p.nombre}, ${p.unidad}` : p.nombre);

export const mesCorto = (t: string) => (t.length === 7 ? `${MESES[Number(t.slice(5)) - 1].slice(0, 3)} ${t.slice(0, 4)}` : fechaTexto(t));
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;

export const PARAMETROS_AIRE_VISOR = ["PM25", "PM10", "O38H", "CO8H", "SO21H", "NO21H"];

/** Punto con dato que el mapa no puede mostrar. */
export type SinUbicar = { red: Red; nombre: string };
type Opcion = { codigo: string; nombre: string };
/** Estación que midió el dato elegido en otras fechas. En el mapa va en gris. */
export type EstacionSinDato = Pick<PuntoVisor, "id" | "red" | "codigo" | "nombre" | "municipio" | "lat" | "lon"> & { desde: string; hasta: string };
export type Visor = {
  periodo: Periodo;
  disponible: Rango;
  /** Meses con datos de alguna red, «AAAA-MM». */
  meses: string[];
  /** Último dato de cada red en lo que dibuja el visor. */
  ultimos: Partial<Record<Red, string>>;
  parametro: string;
  parametros: Opcion[];
  /** Dato que se dibuja de las corrientes y de las estaciones hidrometeorológicas, y los que se pueden elegir. */
  agua: string;
  aguas: Opcion[];
  hidro: string;
  hidros: Opcion[];
  /** Último dato de cada punto en vez del resumen del periodo. */
  ultimo: boolean;
  /** Redes que se muestran al abrir. */
  redes: Red[];
  /** Categorías oficiales de lo que se dibuja; sin ellas, los rangos salen de los puntos. */
  escalas: Partial<Record<Red, readonly Categoria[]>>;
  puntos: PuntoVisor[];
  tramos: TramoRio[];
  limites: Limite[];
  sinCoordenadas: SinUbicar[];
  fuera: SinUbicar[];
  /** Estaciones de cada red que han medido el dato elegido y las que lo tienen en el periodo. */
  cuentas: Record<Red, { total: number; conDato: number }>;
  sinDato: EstacionSinDato[];
};

export async function consultarVisor(sp: Busqueda): Promise<Visor | null> {
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const { estaciones, series: catalogo, meses } = await catalogoRed();
  const conSerie = (red: Red, parametro: string) => catalogo.filter((s) => s.parametro === parametro && s.estacionId.startsWith(`${red}:`));
  const parametros = PARAMETROS_AIRE_VISOR.filter((p) => tieneIca(p) && conSerie("AIRE", p).length > 0);
  const parametro = parametros.find((p) => p === uno("parametro")) ?? parametros[0] ?? "PM25";
  const opciones = (red: Red) => PARAMETROS.filter((x) => x.red === red && conSerie(red, x.codigo).length > 0);
  const [aguas, hidros] = [opciones("MDC"), opciones("RHC")];
  const pAgua = aguas.find((x) => x.codigo === uno("agua")) ?? parametroDe("MDC", "ICA7")!;
  const pHidro = hidros.find((x) => x.codigo === uno("hidro")) ?? parametroDe("RHC", "PRECIPITACION")!;
  const verUltimo = uno("ver") === "ultimo";
  const pedidas = (uno("red") ?? "").split(",");
  const redes = (["AIRE", "MDC", "RHC"] as const).filter((r) => pedidas.includes(r));
  const [aire, agua, hidro] = [conSerie("AIRE", parametro), conSerie("MDC", pAgua.codigo), conSerie("RHC", pHidro.codigo)];
  const disponible = disponibilidad([...aire, ...agua, ...hidro]);
  if (!disponible) return null;
  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "1");
  const total = diasEntre(periodo.desde, periodo.hasta);
  const ids = (xs: { estacionId: string }[]) => xs.map((s) => s.estacionId);

  const [tAire, tHidro, sAire, sHidro, sAgua] = await Promise.all([
    aire.length ? tableroAire(parametro, ids(aire), periodo) : null,
    db.$queryRaw<{ estacionId: string; suma: number; dias: number; minimo: number; maximo: number; ultima: string; ultimoValor: number }[]>`
      SELECT "estacionId", sum("valor")::float8 AS suma, count(*)::int AS dias, min("valor")::float8 AS minimo, max("valor")::float8 AS maximo,
        to_char(max("fecha"), 'YYYY-MM-DD') AS ultima, (array_agg("valor" ORDER BY "fecha" DESC))[1]::float8 AS "ultimoValor" FROM "MonitoreoDato"
      WHERE "parametro" = ${pHidro.codigo} AND "estacionId" = ANY(${ids(hidro)}::text[]) AND "fecha" BETWEEN ${periodo.desde}::date AND ${periodo.hasta}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS}) GROUP BY 1`,
    series(parametro, ids(aire), periodo, "media"),
    AFORO(pHidro) ? new Map<string, FilaSerie[]>() : series(pHidro.codigo, ids(hidro), periodo, pHidro.acumulado ? "suma" : "media"),
    db.$queryRaw<(FilaSerie & { menorQue: boolean })[]>`
      SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS tramo, "valor", "menorQue" FROM "MonitoreoDato"
      WHERE "parametro" = ${pAgua.codigo} AND "estacionId" = ANY(${ids(agua)}::text[]) AND "fecha" BETWEEN ${periodo.desde}::date AND ${periodo.hasta}::date ORDER BY 1, 2`,
  ]);
  const p = parametroDe("AIRE", parametro)!;
  const porId = new Map(estaciones.map((e) => [e.id, e]));
  const sinCoordenadas: SinUbicar[] = [];
  const fuera: SinUbicar[] = [];
  const lugar = (id: string, registrar = true) => {
    const e: EstacionRed | undefined = porId.get(id);
    if (!e) return null;
    const nombre = e.red === "MDC" ? [codigoPunto(e.codigo), e.nombre].filter((x, i) => i || !e.nombre.includes(x)).join(" ") : nombreCorto(e);
    if (e.latitud === null || e.longitud === null) {
      if (registrar) sinCoordenadas.push({ red: e.red, nombre });
      return null;
    }
    const municipio = municipioDe(e.latitud, e.longitud);
    if (!municipio) {
      if (registrar) fuera.push({ red: e.red, nombre });
      return null;
    }
    return { id, red: e.red, codigo: e.red === "MDC" ? codigoPunto(e.codigo) : e.codigo, nombre: e.red === "MDC" ? e.nombre : nombreCorto(e), municipio, lat: e.latitud, lon: e.longitud };
  };
  const puntos: PuntoVisor[] = [];

  const ultimoAire = tAire?.estaciones.reduce((m, f) => (f.ultimo.fecha > m ? f.ultimo.fecha : m), "") ?? "";
  // Igual que en el tablero: una estación con más de 30 días de atraso no muestra un ICA viejo como si fuera el actual.
  for (const f of tAire?.estaciones.filter((x) => x.ultimo.fecha >= sumarDias(ultimoAire, -30)) ?? []) {
    const l = lugar(f.clave);
    if (!l) continue;
    const ica = calcularIca(parametro, f.ultimo.valor)!;
    puntos.push({
      ...l,
      valor: ica,
      texto: String(ica),
      indicador: "ICA del aire",
      categoria: categoriaIca(ica),
      fecha: f.ultimo.fecha,
      incompleto: false,
      detalle: [
        ["Último día válido", `${fechaTexto(f.ultimo.fecha)}, ${numero(f.ultimo.valor)} ${p.unidad}`],
        ["Promedio del periodo", `${numero(f.promedio)} ${p.unidad}`],
        ["Días válidos", f.n.toLocaleString("es-CO")],
        [`Días sobre ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`, f.sobre.toLocaleString("es-CO")],
      ],
      serie: (sAire.get(f.clave) ?? []).slice(-VALORES_SERIE).map((s) => ({ etiqueta: `${mesCorto(s.tramo)}: ${numero(s.valor)} ${p.unidad}`, valor: s.valor, color: categoriaIca(calcularIca(parametro, s.valor)!).fondo })),
      tituloSerie: `${total <= MAX_DIAS_DIARIO ? "Dato diario" : "Media mensual"}, ${p.unidad}`,
    });
  }

  // Lo que requiere más atención va primero, en la lista y en el reporte.
  puntos.sort((a, b) => b.valor - a.valor);

  const muestras = Map.groupBy(sAgua, (s) => s.estacionId);
  const oficial = OFICIALES[pAgua.codigo];
  const cifra = (v: number) => (oficial && pAgua.codigo !== "FOSFOROTOTAL" ? textoIca7(v) : numero(v));
  /** Bajo el límite del método el laboratorio reporta «menor que», no una cifra. */
  const muestra = (m: { valor: number; menorQue: boolean }) => `${m.menorQue ? "< " : ""}${cifra(m.valor)}`;
  const valoresAgua = new Map([...muestras].map(([id, ms]) => [id, verUltimo ? ms[ms.length - 1].valor : mediana(ms.map((m) => m.valor))]));
  const deAgua = oficial?.de ?? escalaDe("MDC", [...valoresAgua.values()]);
  for (const [id, valor] of [...valoresAgua].sort((a, b) => (pAgua.mejor === "mas" ? a[1] - b[1] : b[1] - a[1]))) {
    const l = lugar(id);
    if (!l) continue;
    const ms = muestras.get(id)!;
    const valores = ms.map((m) => m.valor);
    const ultima = ms[ms.length - 1];
    puntos.push({
      ...l,
      valor,
      texto: verUltimo ? muestra(ultima) : cifra(valor),
      indicador: `${rotulo(pAgua)} (${verUltimo ? "último muestreo" : "mediana"})`,
      categoria: deAgua(valor),
      fecha: ultima.tramo,
      incompleto: false,
      detalle: [
        ["Muestras", ms.length.toLocaleString("es-CO")],
        ["Rango", ms.length > 1 ? `${cifra(Math.min(...valores))} a ${cifra(Math.max(...valores))}` : cifra(valor)],
        ["Último muestreo", `${fechaTexto(ultima.tramo)}, ${muestra(ultima)}`],
      ],
      serie: ms.slice(-VALORES_SERIE).map((m) => ({ etiqueta: `${fechaTexto(m.tramo)}: ${muestra(m)}`, valor: m.valor, color: oficial ? oficial.de(m.valor).fondo : COLOR_SERIE.MDC })),
      tituloSerie: `${rotulo(pAgua)}, cada muestra`,
    });
  }

  const lluvia = !!pHidro.acumulado;
  // Con más de un año se compara la lluvia media de un año, no la suma de periodos de distinta duración.
  const anual = lluvia && total > 366 && !verUltimo;
  const unidad = pHidro.unidad ?? "";
  const valorHidro = (x: (typeof tHidro)[number]) => (verUltimo ? x.ultimoValor : !lluvia ? x.suma / x.dias : anual ? (x.suma / x.dias) * 365.25 : x.suma);
  const deHidro = lluvia ? null : escalaDe("RHC", tHidro.map(valorHidro));
  for (const x of tHidro.sort((a, b) => valorHidro(b) - valorHidro(a))) {
    const l = lugar(x.estacionId);
    if (!l) continue;
    const valor = valorHidro(x);
    puntos.push({
      ...l,
      valor,
      texto: `${lluvia && !verUltimo ? Math.round(valor).toLocaleString("es-CO") : numero(valor)} ${unidad}${anual ? " por año" : ""}`.trim(),
      indicador: `${pHidro.nombre} (${verUltimo ? "último día con dato" : lluvia ? (anual ? "media anual" : "total del periodo") : "media del periodo"})`,
      categoria: deHidro?.(valor) ?? null,
      fecha: x.ultima,
      incompleto: !verUltimo && !AFORO(pHidro) && x.dias < Math.min(total, 365) * FRACCION_MES,
      detalle: [
        AFORO(pHidro) ? ["Aforos", x.dias.toLocaleString("es-CO")] : ["Días con dato", `${x.dias.toLocaleString("es-CO")} de ${plural(total, "día", "días")}`],
        lluvia ? ["Día de mayor lluvia", `${numero(x.maximo)} mm`] : ["Rango", `${numero(x.minimo)} a ${numero(x.maximo)} ${unidad}`.trim()],
        ["Último dato", `${fechaTexto(x.ultima)}, ${numero(x.ultimoValor)} ${unidad}`.trim()],
        ...(esAutomatica(l) ? ([["Equipo", "Estación automática, la misma de calidad del aire"]] as [string, string][]) : []),
      ],
      serie: (sHidro.get(x.estacionId) ?? []).slice(-VALORES_SERIE).map((s) => ({ etiqueta: `${mesCorto(s.tramo)}: ${numero(s.valor)} ${unidad}`.trim(), valor: s.valor, color: lluvia ? COLOR_LLUVIA : COLOR_SERIE.RHC })),
      tituloSerie: `${lluvia ? "Lluvia" : pHidro.nombre}, ${total <= MAX_DIAS_DIARIO ? "dato diario" : lluvia ? "total mensual" : "media mensual"}${unidad && `, ${unidad}`}`,
    });
  }

  const recientes = tAire?.estaciones.filter((x) => x.ultimo.fecha >= sumarDias(ultimoAire, -30)).length ?? 0;
  const conDato = new Set([...puntos.map((x) => x.id), ...muestras.keys(), ...tHidro.map((x) => x.estacionId)]);
  const sinDato = [...aire, ...agua, ...hidro].flatMap((s) => {
    const l = conDato.has(s.estacionId) ? null : lugar(s.estacionId, false);
    return l ? [{ ...l, desde: s.desde, hasta: s.hasta }] : [];
  });

  return {
    periodo,
    disponible,
    meses: [...new Set(Object.values(meses).flat())].sort(),
    ultimos: { AIRE: disponibilidad(aire)?.hasta, MDC: disponibilidad(agua)?.hasta, RHC: disponibilidad(hidro)?.hasta },
    parametro,
    parametros: parametros.map((codigo) => ({ codigo, nombre: parametroDe("AIRE", codigo)!.nombre })),
    agua: pAgua.codigo,
    aguas: aguas.map(({ codigo, nombre }) => ({ codigo, nombre })),
    hidro: pHidro.codigo,
    hidros: hidros.map(({ codigo, nombre }) => ({ codigo, nombre })),
    ultimo: verUltimo,
    redes: redes.length ? redes : ["AIRE", "MDC", "RHC"],
    escalas: { AIRE: CATEGORIAS_ICA, ...(oficial && { MDC: oficial.categorias }) },
    puntos,
    tramos: tramosConPuntos(puntos),
    limites: geografia().limites,
    sinCoordenadas,
    fuera,
    cuentas: { AIRE: { total: aire.length, conDato: recientes }, MDC: { total: agua.length, conDato: muestras.size }, RHC: { total: hidro.length, conDato: tHidro.length } },
    sinDato,
  };
}
