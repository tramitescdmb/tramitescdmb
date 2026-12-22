import { fechaValida, tieneIca, type Rango } from "@/lib/red-monitoreo";
import { catalogoRed, disponibilidad, type Busqueda, type EstacionRed, type SerieDisponible } from "@/lib/red-monitoreo-datos";
import { periodosInforme, tipoInforme } from "@/lib/red-monitoreo-informe";

export type RedInforme = "AIRE" | "MDC";
export type ConsultaInforme = { red: RedInforme; estaciones: EstacionRed[]; elegidas: EstacionRed[]; rango: Rango; disponible: Rango; rapidos: Rango[] };

export const redInforme = (v: Busqueda[string]): RedInforme => ([v].flat()[0] === "MDC" ? "MDC" : "AIRE");

const ENTRA: Record<RedInforme, (s: SerieDisponible) => boolean> = {
  AIRE: (s) => s.estacionId.startsWith("AIRE:") && tieneIca(s.parametro),
  MDC: (s) => s.estacionId.startsWith("MDC:"),
};

/** Los muestreos de corrientes son de pocas veces al año: su informe es anual o trimestral. */
function periodos(red: RedInforme, ultimo: string): Rango[] {
  const todos = periodosInforme(ultimo);
  return red === "AIRE" ? todos : [...todos.filter((r) => tipoInforme(r) === "anual"), ...todos.filter((r) => tipoInforme(r) === "trimestral")];
}

/** Los filtros del informe. Sin fechas válidas toma el último periodo completo: el mes en aire, el año en corrientes. Null si la red no tiene datos. */
export async function leerConsultaInforme(sp: Busqueda): Promise<ConsultaInforme | null> {
  const red = redInforme(sp.red);
  const { estaciones: todas, series } = await catalogoRed();
  const propias = series.filter(ENTRA[red]);
  const disponible = disponibilidad(propias);
  if (!disponible) return null;
  const ids = new Set(propias.map((s) => s.estacionId));
  const estaciones = todas.filter((e) => ids.has(e.id));
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = estaciones.filter((e) => pedidas.has(e.id));
  const rapidos = periodos(red, disponible.hasta).filter((r) => r.hasta >= disponible.desde);
  const [desde, hasta] = [sp.desde, sp.hasta].map((v) => fechaValida(Array.isArray(v) ? v[0] : v));
  const rango = desde && hasta ? (desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde }) : (rapidos[0] ?? disponible);
  return { red, estaciones, elegidas: marcadas.length ? marcadas : estaciones, rango, disponible, rapidos };
}
