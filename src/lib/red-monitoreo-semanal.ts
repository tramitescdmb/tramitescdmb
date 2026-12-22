import { db } from "@/lib/db";
import { calcularIca, categoriaIca, HORAS_MINIMAS, NOTAS_SERIE, parametroDe, sumarDias, type Rango } from "@/lib/red-monitoreo";
import type { EstacionRed, SerieDisponible } from "@/lib/red-monitoreo-datos";
import { MESES } from "@/lib/red-monitoreo-estadistica";

/** Contaminantes del reporte semanal: los que la norma evalúa con el promedio de 24 horas y tienen ICA del aire. */
export const CONTAMINANTES_SEMANA = [
  { codigo: "PM25", sigla: "PM2.5" },
  { codigo: "PM10", sigla: "PM10" },
] as const;
export type ContaminanteSemana = (typeof CONTAMINANTES_SEMANA)[number];

export const contaminanteSemana = (v: unknown): ContaminanteSemana => CONTAMINANTES_SEMANA.find((c) => c.codigo === v) ?? CONTAMINANTES_SEMANA[0];

/** La semana de lunes a domingo que contiene la fecha. */
export function semanaDe(fecha: string): Rango {
  const desde = sumarDias(fecha, -((new Date(fecha).getUTCDay() + 6) % 7));
  return { desde, hasta: sumarDias(desde, 6) };
}

/** La última semana completa hasta el último dato. */
export function ultimaSemana(hasta: string): Rango {
  const s = semanaDe(hasta);
  return s.hasta <= hasta ? s : semanaDe(sumarDias(s.desde, -1));
}

/** El SVCA numera los reportes de PM2.5 de corrido: el R253 es el de la semana del 14 al 20 de diciembre de 2026. */
const REFERENCIA = { numero: 253, desde: "2026-12-14" };
export function numeroReporte(contaminante: string, desde: string): number | null {
  if (contaminante !== "PM25") return null;
  const n = REFERENCIA.numero + Math.round((Date.parse(desde) - Date.parse(REFERENCIA.desde)) / (7 * 86_400_000));
  return n > 0 ? n : null;
}

export function periodoSemana({ desde, hasta }: Rango): string {
  const [d, h] = [desde, hasta].map((f) => ({ dia: Number(f.slice(8)), mes: MESES[Number(f.slice(5, 7)) - 1], anio: f.slice(0, 4) }));
  if (d.anio !== h.anio) return `${d.dia} de ${d.mes} de ${d.anio} al ${h.dia} de ${h.mes} de ${h.anio}`;
  return `${d.dia}${d.mes === h.mes ? "" : ` de ${d.mes}`} al ${h.dia} de ${h.mes} de ${h.anio}`;
}

/** Nombre del archivo, como los publica el SVCA: R0253.I2026-12-14-F2026-12-20. */
export function archivoSemana(contaminante: ContaminanteSemana, numero: number | null, { desde, hasta }: Rango): string {
  return `${numero === null ? contaminante.codigo : `R${String(numero).padStart(4, "0")}`}.I${desde}-F${hasta}`;
}

export type DiaSemana = { fecha: string; valor: number | null; ica: number | null; categoria: ReturnType<typeof categoriaIca> | null };
export type EstacionSemana = { id: string; numero: number; nombre: string; nota: string | null; latitud: number | null; longitud: number | null; dias: DiaSemana[] };
export type ReporteSemana = { contaminante: ContaminanteSemana; rango: Rango; periodo: string; numero: number | null; limite: number; estaciones: EstacionSemana[] };

/** Días sin datos después de los cuales una estación deja de salir en el reporte como «No disponible». */
const DIAS_ESPERA = 60;

/** Las estaciones que medían el contaminante en esa semana. */
export function estacionesSemana(estaciones: EstacionRed[], series: SerieDisponible[], contaminante: string, { desde, hasta }: Rango): EstacionRed[] {
  const activas = new Set(series.filter((s) => s.parametro === contaminante && s.desde <= hasta && s.hasta >= sumarDias(desde, -DIAS_ESPERA)).map((s) => s.estacionId));
  return estaciones.filter((e) => e.red === "AIRE" && activas.has(e.id));
}

/** Numera las estaciones de sur a norte, como el reporte del SVCA. */
export function componerSemana(contaminante: ContaminanteSemana, rango: Rango, estaciones: EstacionRed[], filas: { estacionId: string; fecha: string; valor: number }[]): ReporteSemana {
  const fechas = Array.from({ length: 7 }, (_, i) => sumarDias(rango.desde, i));
  const valores = new Map(filas.map((f) => [`${f.estacionId}|${f.fecha}`, f.valor]));
  const orden = [...estaciones].sort((a, b) => (a.latitud ?? 90) - (b.latitud ?? 90) || a.nombre.localeCompare(b.nombre, "es"));
  const numero = numeroReporte(contaminante.codigo, rango.desde);
  return {
    contaminante,
    rango,
    periodo: periodoSemana(rango),
    numero,
    limite: parametroDe("AIRE", contaminante.codigo)!.limite!.valor,
    estaciones: orden.map((e, i) => ({
      id: e.id,
      numero: i + 1,
      nombre: e.nombre,
      nota: NOTAS_SERIE[`${e.id}|${contaminante.codigo}`] ?? null,
      latitud: e.latitud,
      longitud: e.longitud,
      dias: fechas.map((fecha) => {
        const valor = valores.get(`${e.id}|${fecha}`) ?? null;
        const ica = valor === null ? null : calcularIca(contaminante.codigo, valor);
        return { fecha, valor, ica, categoria: ica === null ? null : categoriaIca(ica) };
      }),
    })),
  };
}

export async function armarSemana(contaminante: ContaminanteSemana, rango: Rango, estaciones: EstacionRed[]): Promise<ReporteSemana> {
  const filas = await db.$queryRaw<{ estacionId: string; fecha: string; valor: number }[]>`
    SELECT "estacionId", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
    WHERE "estacionId" = ANY(${estaciones.map((e) => e.id)}::text[]) AND "parametro" = ${contaminante.codigo}
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})`;
  return componerSemana(contaminante, rango, estaciones, filas);
}
