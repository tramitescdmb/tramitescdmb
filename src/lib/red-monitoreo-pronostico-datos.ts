import { db } from "@/lib/db";
import { HORAS_MINIMAS, parametroDe, type Parametro } from "@/lib/red-monitoreo";
import { modeloAire } from "@/lib/red-monitoreo-cams";
import { catalogoRed, type EstacionRed } from "@/lib/red-monitoreo-datos";
import type { Dia } from "@/lib/red-monitoreo-estadistica";
import { ajustar, comprobar, emparejar, esConfiable, estimar, type Comprobacion, type Estimado } from "@/lib/red-monitoreo-pronostico";

export const PRONOSTICABLES = ["PM25", "PM10", "O38H"].map((c) => parametroDe("AIRE", c)!);

export type EstacionPronostico = {
  estacion: EstacionRed;
  ultimo: string;
  medidos: Dia[];
  comprobacion: Comprobacion | null;
  /** Vacío si la estación no pasa la comprobación. */
  estimados: Estimado[];
};

/** Las estaciones que dejaron de medir hace más de un año no se pronostican. */
const MAX_ATRASO = 365 * 86_400_000;

export async function pronosticoAire(p: Parametro, hoy: string) {
  const [modelo, { estaciones, series }] = await Promise.all([modeloAire(hoy), catalogoRed()]);
  if (!modelo) return null;
  const vigentes = series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith("AIRE:") && Date.parse(hoy) - Date.parse(s.hasta) <= MAX_ATRASO);
  const filas = await db.monitoreoDato.findMany({
    where: { parametro: p.codigo, estacionId: { in: vigentes.map((s) => s.estacionId) }, fecha: { gte: new Date("2022-08-01") }, OR: [{ horas: null }, { horas: { gte: HORAS_MINIMAS } }] },
    select: { estacionId: true, fecha: true, valor: true },
    orderBy: { fecha: "asc" },
  });
  const porEstacion = Map.groupBy(filas, (f) => f.estacionId);
  const delModelo = modelo.series[p.codigo];
  const salida = vigentes.flatMap((s): EstacionPronostico[] => {
    const estacion = estaciones.find((e) => e.id === s.estacionId);
    const medidos = (porEstacion.get(s.estacionId) ?? []).map((f) => ({ fecha: f.fecha.toISOString().slice(0, 10), valor: f.valor }));
    if (!estacion || !medidos.length) return [];
    const pares = emparejar(medidos, delModelo);
    const [ajuste, comprobacion] = [ajustar(pares), comprobar(pares)];
    const estimados = ajuste && esConfiable(comprobacion) ? estimar(ajuste, comprobacion, delModelo, p.limite?.valor) : [];
    return [{ estacion, ultimo: medidos[medidos.length - 1].fecha, medidos, comprobacion, estimados }];
  });
  return { consultado: modelo.consultado, estaciones: salida.sort((a, b) => a.estacion.nombre.localeCompare(b.estacion.nombre, "es")) };
}
