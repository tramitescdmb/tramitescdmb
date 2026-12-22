import { fechaValida, tieneIca, type Rango } from "@/lib/red-monitoreo";
import { catalogoRed, disponibilidad, type Busqueda, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { periodosInforme } from "@/lib/red-monitoreo-informe";

export type ConsultaInforme = { estaciones: EstacionRed[]; elegidas: EstacionRed[]; rango: Rango; disponible: Rango; rapidos: Rango[] };

/** Los filtros del informe. Sin fechas válidas toma el último mes completo. Null si no hay datos de material particulado. */
export async function leerConsultaInforme(sp: Busqueda): Promise<ConsultaInforme | null> {
  const { estaciones: todas, series } = await catalogoRed();
  const propias = series.filter((s) => s.estacionId.startsWith("AIRE:") && tieneIca(s.parametro));
  const disponible = disponibilidad(propias);
  if (!disponible) return null;
  const ids = new Set(propias.map((s) => s.estacionId));
  const estaciones = todas.filter((e) => ids.has(e.id));
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = estaciones.filter((e) => pedidas.has(e.id));
  const rapidos = periodosInforme(disponible.hasta).filter((r) => r.hasta >= disponible.desde);
  const [desde, hasta] = [sp.desde, sp.hasta].map((v) => fechaValida(Array.isArray(v) ? v[0] : v));
  const rango = desde && hasta ? (desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde }) : (rapidos[0] ?? disponible);
  return { estaciones, elegidas: marcadas.length ? marcadas : estaciones, rango, disponible, rapidos };
}
