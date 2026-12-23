import { fechaValida, tieneIca, type Rango } from "@/lib/red-monitoreo";
import { catalogoRed, disponibilidad, type Busqueda, type EstacionRed, type SerieDisponible } from "@/lib/red-monitoreo-datos";
import { finDeTrimestre, periodosInforme, tipoInforme } from "@/lib/red-monitoreo-informe";

export type RedInforme = "AIRE" | "MDC";
export type ConsultaInforme = { red: RedInforme; estaciones: EstacionRed[]; elegidas: EstacionRed[]; rango: Rango; disponible: Rango; meses: string[]; rapidos: Rango[] };

export const redInforme = (v: Busqueda[string]): RedInforme => ([v].flat()[0] === "MDC" ? "MDC" : "AIRE");

const ENTRA: Record<RedInforme, (s: SerieDisponible) => boolean> = {
  AIRE: (s) => s.estacionId.startsWith("AIRE:") && tieneIca(s.parametro),
  MDC: (s) => s.estacionId.startsWith("MDC:"),
};

/**
 * Los muestreos de corrientes son de pocas veces al año: su informe es anual o trimestral, y el trimestre está completo cuando
 * termina en el calendario, aunque su último muestreo sea anterior. Incluye lo corrido del año del último muestreo.
 */
export function periodosConsulta(red: RedInforme, ultimo: string, hoy: string): Rango[] {
  if (red === "AIRE") return periodosInforme(ultimo);
  const cierre = finDeTrimestre(ultimo);
  const todos = periodosInforme(cierre < hoy ? cierre : ultimo);
  const corrido = { desde: `${ultimo.slice(0, 4)}-01-01`, hasta: ultimo };
  const anuales = todos.filter((r) => tipoInforme(r) === "anual");
  return [...(anuales.some((r) => r.desde === corrido.desde) ? [] : [corrido]), ...anuales, ...todos.filter((r) => tipoInforme(r) === "trimestral")];
}

/** Los filtros del informe. Sin fechas válidas toma el último periodo completo: el mes en aire, el año en corrientes. Null si la red no tiene datos. */
export async function leerConsultaInforme(sp: Busqueda): Promise<ConsultaInforme | null> {
  const red = redInforme(sp.red);
  const { estaciones: todas, series, meses } = await catalogoRed();
  const propias = series.filter(ENTRA[red]);
  const disponible = disponibilidad(propias);
  if (!disponible) return null;
  const ids = new Set(propias.map((s) => s.estacionId));
  const estaciones = todas.filter((e) => ids.has(e.id));
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = estaciones.filter((e) => pedidas.has(e.id));
  const rapidos = periodosConsulta(red, disponible.hasta, new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" })).filter((r) => r.hasta >= disponible.desde);
  const [desde, hasta] = [sp.desde, sp.hasta].map((v) => fechaValida(Array.isArray(v) ? v[0] : v));
  const rango = desde && hasta ? (desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde }) : (rapidos.find((r) => tipoInforme(r)) ?? disponible);
  return { red, estaciones, elegidas: marcadas.length ? marcadas : estaciones, rango, disponible, meses: meses[red], rapidos };
}
