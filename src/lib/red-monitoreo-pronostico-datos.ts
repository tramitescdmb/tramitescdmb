import { db } from "@/lib/db";
import { HORAS_MINIMAS, parametroDe, sumarDias, type Parametro } from "@/lib/red-monitoreo";
import { catalogoRed, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { mediana, type Dia } from "@/lib/red-monitoreo-estadistica";
import { ARCHIVO, conteo, incendiosHasta } from "@/lib/red-monitoreo-incendios";
import { ajustar, comprobar, efectoIncendios, emparejar, esConfiable, estimar, type Comprobacion, type Estimado } from "@/lib/red-monitoreo-pronostico";

export const PRONOSTICABLES = ["PM25", "PM10", "O38H"].map((c) => parametroDe("AIRE", c)!);
/** Hoy y los cuatro días siguientes. */
export const DIAS_PRONOSTICO = 5;

export type EstacionPronostico = {
  estacion: EstacionRed;
  /** La comprobación de cada día de anticipación: hoy, mañana y los siguientes. */
  comprobaciones: (Comprobacion | null)[];
  /** Solo los días cuya comprobación pasa. */
  estimados: Estimado[];
  /** Lo medido en el mes calendario de hoy, todos los años, y el efecto de los incendios recientes frente a los de ese mes. */
  habitual: { mediana: number; incendios: number } | null;
};
/** Con menos días medidos en ese mes, la mediana no lo representa. */
const DIAS_HABITUAL = 30;

/** Las estaciones que dejaron de medir hace más de un año no se pronostican. */
const MAX_ATRASO = 365 * 86_400_000;

/** Promedios diarios válidos de las estaciones del aire vigentes, dentro del archivo de incendios. */
export async function serieAire(parametro: string, hoy: string): Promise<{ estacion: EstacionRed; dias: Dia[] }[]> {
  const { estaciones, series } = await catalogoRed();
  const vigentes = series.filter((s) => s.parametro === parametro && s.estacionId.startsWith("AIRE:") && Date.parse(hoy) - Date.parse(s.hasta) <= MAX_ATRASO);
  const filas = await db.monitoreoDato.findMany({
    where: { parametro, estacionId: { in: vigentes.map((s) => s.estacionId) }, fecha: { gte: new Date(ARCHIVO.desde) }, OR: [{ horas: null }, { horas: { gte: HORAS_MINIMAS } }] },
    select: { estacionId: true, fecha: true, valor: true },
    orderBy: { fecha: "asc" },
  });
  const porEstacion = Map.groupBy(filas, (f) => f.estacionId);
  return vigentes
    .flatMap((s) => {
      const estacion = estaciones.find((e) => e.id === s.estacionId);
      const dias = (porEstacion.get(s.estacionId) ?? []).map((f) => ({ fecha: f.fecha.toISOString().slice(0, 10), valor: f.valor }));
      return estacion && dias.length ? [{ estacion, dias }] : [];
    })
    .sort((a, b) => a.estacion.nombre.localeCompare(b.estacion.nombre, "es"));
}

export async function pronosticoAire(p: Parametro, hoy: string) {
  const [incendios, series] = await Promise.all([incendiosHasta(hoy), serieAire(p.codigo, hoy)]);
  const conocidos = new Map<string, [number, number] | null>();
  const hasta = (dia: string) => {
    if (!conocidos.has(dia)) conocidos.set(dia, conteo(incendios, dia));
    return conocidos.get(dia)!;
  };
  // El último día completo de incendios es ayer: con anticipación `k`, la estimación usa los incendios hasta k + 1 días antes.
  const estaciones = series.map(({ estacion, dias }): EstacionPronostico => {
    const estimados: Estimado[] = [];
    let habitual: EstacionPronostico["habitual"] = null;
    const comprobaciones = Array.from({ length: DIAS_PRONOSTICO }, (_, k) => {
      const pares = emparejar(dias, (f) => hasta(sumarDias(f, -k - 1)));
      const [ajuste, c] = [ajustar(pares), comprobar(pares)];
      const recientes = hasta(sumarDias(hoy, -1));
      const delMes = pares.filter((x) => x.fecha.slice(5, 7) === hoy.slice(5, 7));
      if (k === 0 && ajuste && recientes && delMes.length >= DIAS_HABITUAL)
        habitual = { mediana: mediana(delMes.map((x) => x.medido)), incendios: efectoIncendios(ajuste, recientes, delMes) };
      if (ajuste && recientes && esConfiable(c)) estimados.push(estimar(ajuste, c, sumarDias(hoy, k), recientes, p.limite?.valor));
      return c;
    });
    return { estacion, comprobaciones, estimados, habitual };
  });
  const ultimaMedicion = series.flatMap((s) => s.dias.at(-1)?.fecha ?? []).sort().at(-1) ?? null;
  // Mediana de las detecciones de cinco días en ese mes calendario, para saber si las recientes son muchas o pocas.
  const totales: number[] = [];
  for (let dia = ARCHIVO.desde; dia <= ARCHIVO.hasta; dia = sumarDias(dia, 1)) {
    const n = dia.slice(5, 7) === hoy.slice(5, 7) ? hasta(dia) : null;
    if (n) totales.push(n[0] + n[1]);
  }
  return { consultado: incendios.consultado, recientes: hasta(sumarDias(hoy, -1)), incendiosDelMes: totales.length ? mediana(totales) : null, ultimaMedicion, estaciones };
}
