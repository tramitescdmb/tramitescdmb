import { db } from "@/lib/db";
import { CONTAMINANTES_NIVEL, leerPeriodo } from "@/lib/red-monitoreo";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { catalogoRed, disponibilidad, leerConsulta, type Busqueda } from "@/lib/red-monitoreo-datos";
import { capturaDatos, seriesDetenidas } from "@/lib/red-monitoreo-estado";
import { episodios, NIVELES } from "@/lib/red-monitoreo-niveles";
import { continuidad } from "@/lib/red-monitoreo-resumen";

/** Datos de «Estado de la red». Los usan la pantalla y su descarga, para que siempre digan lo mismo. */
export async function consultarEstado(sp: Busqueda, esAdmin: boolean) {
  const c = await leerConsulta({ ...sp, red: "AIRE" }, esAdmin, "1");
  const { estaciones, series } = await catalogoRed();
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const cortos = new Map(estaciones.map((e) => [e.id, nombreCorto(e)]));
  const elegidas = new Set(c.elegidas.map((e) => e.id));
  const propias = series.filter((s) => s.parametro === c.parametro.codigo && elegidas.has(s.estacionId) && s.desde <= c.hasta && s.hasta >= c.desde);
  const [{ tramos, filas }, cortes] = await Promise.all([capturaDatos(c.parametro.codigo, propias, c), continuidad(c.parametro.codigo, propias, c)]);
  const corteDe = new Map(cortes.map((x) => [x.estacionId, x]));
  return {
    c,
    nombre: (id: string) => nombres.get(id) ?? id,
    corto: (id: string) => cortos.get(id) ?? id,
    tramos,
    filas: filas
      .map((f) => ({ ...f, ...corteDe.get(f.estacionId)! }))
      .sort((a, b) => a.total - b.total || nombres.get(a.estacionId)!.localeCompare(nombres.get(b.estacionId)!, "es")),
    ...seriesDetenidas(series),
  };
}

/** Datos de «Niveles de prevención, alerta y emergencia», para la pantalla y su descarga. */
export async function consultarNiveles(sp: Busqueda) {
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const { estaciones: todas, series, meses } = await catalogoRed();
  const picos = series.filter((s) => s.estacionId.startsWith("AIRE:") && s.parametro.startsWith("PICO"));
  const contaminantes = CONTAMINANTES_NIVEL.filter((c) => picos.some((s) => s.parametro === `PICO${c.codigo}`));
  const elegido = contaminantes.find((c) => c.codigo === uno("contaminante"));
  const propias = picos.filter((s) => !elegido || s.parametro === `PICO${elegido.codigo}`);
  const ids = new Set(propias.map((s) => s.estacionId));
  const estaciones = todas.filter((e) => ids.has(e.id));
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = estaciones.filter((e) => pedidas.has(e.id));
  const elegidas = marcadas.length ? marcadas : estaciones;
  const enConsulta = new Set(elegidas.map((e) => e.id));
  const disponible = disponibilidad(propias.filter((s) => enConsulta.has(s.estacionId)));
  if (!disponible) return null;

  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "todo");
  const parametros = (elegido ? [elegido] : contaminantes).flatMap(({ codigo }) => [`PICO${codigo}`, ...NIVELES.map((_, i) => `NIVEL${i + 1}${codigo}`)]);
  const filas = await db.monitoreoDato.findMany({
    where: { estacionId: { in: [...enConsulta] }, parametro: { in: parametros }, fecha: { gte: new Date(periodo.desde), lte: new Date(periodo.hasta) } },
    select: { estacionId: true, parametro: true, fecha: true, valor: true, horas: true },
  });
  const nombres = new Map(todas.map((e) => [e.id, e.nombre]));
  const cortos = new Map(todas.map((e) => [e.id, nombreCorto(e)]));
  return {
    contaminantes,
    elegido,
    estaciones,
    /** Las que tienen datos por hora de algún contaminante, y el primer y último día que cubren. */
    estacionesRed: todas.filter((e) => picos.some((s) => s.estacionId === e.id)),
    limites: disponibilidad(picos)!,
    meses: meses.AIRE,
    marcadas,
    disponible,
    periodo,
    lista: episodios(filas.map((f) => ({ ...f, fecha: f.fecha.toISOString().slice(0, 10) }))),
    /** Lo que mide cada estación: `estación|contaminante`. */
    miden: new Set(picos.map((s) => `${s.estacionId}|${s.parametro.slice(4)}`)),
    nombre: (id: string) => nombres.get(id) ?? id,
    corto: (id: string) => cortos.get(id) ?? id,
  };
}
