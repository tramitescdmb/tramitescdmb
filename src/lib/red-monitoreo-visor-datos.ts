import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { calcularIca, categoriaIca, diasEntre, FRACCION_MES, HORAS_MINIMAS, leerPeriodo, MAX_DIAS_DIARIO, parametroDe, sumarDias, tieneIca, type Periodo, type Rango, type Red } from "@/lib/red-monitoreo";
import { tableroAgua, tableroAire } from "@/lib/red-monitoreo-analisis";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { catalogoRed, disponibilidad, type Busqueda, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { CATEGORIAS_AGUA, categoriaAgua, MESES, numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto } from "@/lib/red-monitoreo-lecturas";
import { codigoPunto, CORRIENTES } from "@/lib/red-monitoreo-rios";
import { COLOR_LLUVIA, tramosDeRio, type Limite, type PuntoVisor, type TramoRio } from "@/lib/red-monitoreo-visor";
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
async function series(parametro: string, ids: string[], { desde, hasta }: Rango, modo: "media" | "suma"): Promise<Map<string, FilaSerie[]>> {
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

const mesCorto = (t: string) => (t.length === 7 ? `${MESES[Number(t.slice(5)) - 1].slice(0, 3)} ${t.slice(0, 4)}` : fechaTexto(t));
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;

export const PARAMETROS_AIRE_VISOR = ["PM25", "PM10", "O38H", "CO8H", "SO21H", "NO21H"];

export type Visor = {
  periodo: Periodo;
  disponible: Rango;
  /** Último dato de cada red en lo que dibuja el visor. */
  ultimos: Partial<Record<Red, string>>;
  parametro: string;
  parametros: { codigo: string; nombre: string }[];
  puntos: PuntoVisor[];
  tramos: TramoRio[];
  limites: Limite[];
  sinCoordenadas: number;
  fuera: number;
};

export async function consultarVisor(sp: Busqueda): Promise<Visor | null> {
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const { estaciones, series: catalogo } = await catalogoRed();
  const conSerie = (red: Red, parametro: string) => catalogo.filter((s) => s.parametro === parametro && s.estacionId.startsWith(`${red}:`));
  const parametros = PARAMETROS_AIRE_VISOR.filter((p) => tieneIca(p) && conSerie("AIRE", p).length > 0);
  const parametro = parametros.find((p) => p === uno("parametro")) ?? parametros[0] ?? "PM25";
  const [aire, agua, lluvia] = [conSerie("AIRE", parametro), conSerie("MDC", "ICA7"), conSerie("RHC", "PRECIPITACION")];
  const disponible = disponibilidad([...aire, ...agua, ...lluvia]);
  if (!disponible) return null;
  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "1");
  const total = diasEntre(periodo.desde, periodo.hasta);
  const ids = (xs: { estacionId: string }[]) => xs.map((s) => s.estacionId);

  const [tAire, tAgua, tLluvia, sAire, sLluvia, sAgua] = await Promise.all([
    aire.length ? tableroAire(parametro, ids(aire), periodo) : null,
    tableroAgua(ids(agua), periodo),
    db.$queryRaw<{ estacionId: string; suma: number; dias: number; maximo: number; ultima: string }[]>`
      SELECT "estacionId", sum("valor")::float8 AS suma, count(*)::int AS dias, max("valor")::float8 AS maximo, to_char(max("fecha"), 'YYYY-MM-DD') AS ultima FROM "MonitoreoDato"
      WHERE "parametro" = 'PRECIPITACION' AND "estacionId" = ANY(${ids(lluvia)}::text[]) AND "fecha" BETWEEN ${periodo.desde}::date AND ${periodo.hasta}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS}) GROUP BY 1`,
    series(parametro, ids(aire), periodo, "media"),
    series("PRECIPITACION", ids(lluvia), periodo, "suma"),
    db.$queryRaw<FilaSerie[]>`
      SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS tramo, "valor" FROM "MonitoreoDato"
      WHERE "parametro" = 'ICA7' AND "estacionId" = ANY(${ids(agua)}::text[]) AND "fecha" BETWEEN ${periodo.desde}::date AND ${periodo.hasta}::date ORDER BY 1, 2`,
  ]);
  const p = parametroDe("AIRE", parametro)!;
  const porId = new Map(estaciones.map((e) => [e.id, e]));
  let sinCoordenadas = 0;
  let fuera = 0;
  const lugar = (id: string) => {
    const e: EstacionRed | undefined = porId.get(id);
    if (!e || e.latitud === null || e.longitud === null) {
      sinCoordenadas++;
      return null;
    }
    const municipio = municipioDe(e.latitud, e.longitud);
    if (!municipio) {
      fuera++;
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
      categoria: categoriaIca(ica),
      fecha: f.ultimo.fecha,
      incompleto: false,
      detalle: [
        ["Último día válido", `${fechaTexto(f.ultimo.fecha)}, ${numero(f.ultimo.valor)} ${p.unidad}`],
        ["Media del periodo", `${numero(f.promedio)} ${p.unidad}`],
        ["Días válidos", f.n.toLocaleString("es-CO")],
        [`Días sobre ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`, f.sobre.toLocaleString("es-CO")],
      ],
      serie: (sAire.get(f.clave) ?? []).slice(-VALORES_SERIE).map((s) => ({ etiqueta: `${mesCorto(s.tramo)}: ${numero(s.valor)} ${p.unidad}`, valor: s.valor, color: categoriaIca(calcularIca(parametro, s.valor)!).fondo })),
      tituloSerie: `${total <= MAX_DIAS_DIARIO ? "Dato diario" : "Media mensual"}, ${p.unidad}`,
    });
  }

  const muestras = Map.groupBy(sAgua, (s) => s.estacionId);
  for (const u of tAgua.puntos) {
    const l = lugar(u.estacionId);
    if (!l) continue;
    const ms = muestras.get(u.estacionId) ?? [];
    const valores = ms.map((m) => m.valor);
    puntos.push({
      ...l,
      valor: u.valor,
      texto: textoIca7(u.valor),
      categoria: CATEGORIAS_AGUA[categoriaAgua(u.valor)],
      fecha: u.ultima,
      incompleto: false,
      detalle: [
        ["Muestras", u.muestras.toLocaleString("es-CO")],
        ["Rango", valores.length > 1 ? `${textoIca7(Math.min(...valores))} a ${textoIca7(Math.max(...valores))}` : textoIca7(u.valor)],
        ["Último muestreo", fechaTexto(u.ultima)],
      ],
      serie: ms.slice(-VALORES_SERIE).map((m) => ({ etiqueta: `${fechaTexto(m.tramo)}: ${textoIca7(m.valor)}`, valor: m.valor, color: CATEGORIAS_AGUA[categoriaAgua(m.valor)].fondo })),
      tituloSerie: "ICA7 de cada muestra",
    });
  }

  // Con más de un año se compara la lluvia media de un año, no la suma de periodos de distinta duración.
  const anual = total > 366;
  for (const x of tLluvia) {
    const l = lugar(x.estacionId);
    if (!l) continue;
    const mm = anual ? (x.suma / x.dias) * 365.25 : x.suma;
    puntos.push({
      ...l,
      valor: mm,
      texto: `${Math.round(mm).toLocaleString("es-CO")} mm${anual ? " por año" : ""}`,
      categoria: null,
      fecha: x.ultima,
      incompleto: x.dias < Math.min(total, 365) * FRACCION_MES,
      detalle: [
        ["Días con dato", `${x.dias.toLocaleString("es-CO")} de ${plural(total, "día", "días")}`],
        ["Día de mayor lluvia", `${numero(x.maximo)} mm`],
        ["Último dato", fechaTexto(x.ultima)],
      ],
      serie: (sLluvia.get(x.estacionId) ?? []).slice(-VALORES_SERIE).map((s) => ({ etiqueta: `${mesCorto(s.tramo)}: ${numero(s.valor)} mm`, valor: s.valor, color: COLOR_LLUVIA })),
      tituloSerie: total <= MAX_DIAS_DIARIO ? "Lluvia diaria, mm" : "Lluvia mensual, mm",
    });
  }

  return {
    periodo,
    disponible,
    ultimos: { AIRE: disponibilidad(aire)?.hasta, MDC: disponibilidad(agua)?.hasta, RHC: disponibilidad(lluvia)?.hasta },
    parametro,
    parametros: parametros.map((codigo) => ({ codigo, nombre: parametroDe("AIRE", codigo)!.nombre })),
    puntos,
    tramos: tramosConPuntos(puntos),
    limites: geografia().limites,
    sinCoordenadas,
    fuera,
  };
}
