import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { correrDiasHabiles, esDiaHabil, type CalendarioLaboral } from "@/lib/dias-habiles";
import { ESTADOS_ACTIVOS } from "@/lib/correspondencia-panel";

export const CALENDARIO_LABORAL_TAG = "calendario-laboral";

type CalendarioPlano = { diasNoLaborables: string[]; diasHabiles: string[]; diasSemana: number[] };

async function leerCalendario(): Promise<CalendarioPlano> {
  const [dias, config] = await Promise.all([
    db.diaNoLaborado.findMany({ where: { activo: true }, select: { fecha: true, habil: true } }),
    getConfiguracionSitio(),
  ]);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return {
    diasNoLaborables: dias.filter((d) => !d.habil).map((d) => iso(d.fecha)),
    diasHabiles: dias.filter((d) => d.habil).map((d) => iso(d.fecha)),
    diasSemana: [...config.jornadaDiasSemana],
  };
}

const cargar = unstable_cache(leerCalendario, ["calendario-laboral-v2"], { tags: [CALENDARIO_LABORAL_TAG] });

function aCalendario(c: CalendarioPlano): CalendarioLaboral {
  return { diasNoLaborables: new Set(c.diasNoLaborables), diasHabiles: new Set(c.diasHabiles), diasSemana: c.diasSemana };
}

/** Calendario laboral de toda la plataforma: jornada, festivos de ley y excepciones de la entidad. */
export async function getCalendarioLaboral(): Promise<CalendarioLaboral> {
  return aCalendario(await cargar());
}

export async function listarDiasNoLaborados() {
  return db.diaNoLaborado.findMany({ orderBy: { fecha: "desc" } });
}

/**
 * Cuando un día cambia de hábil a no hábil (o al revés), corre un día hábil los términos ya calculados que lo
 * incluyen: PQRSD y memorandos en curso radicados antes de ese día y con vencimiento desde ese día. Así un día
 * festivo que se declara hábil y otro hábil que se declara no laborado no cambian los días de respuesta. Los
 * términos de los flujos de trabajo (Trámites, GECON, SGDEA) se calculan con el calendario vigente y no necesitan
 * ajuste. Los términos suspendidos se recalculan al reactivarse.
 */
async function ajustarTerminos(fechaIso: string, antes: CalendarioLaboral, despues: CalendarioLaboral): Promise<number> {
  const dia = new Date(`${fechaIso}T00:00:00.000Z`);
  const eraHabil = esDiaHabil(dia, antes);
  const esHabil = esDiaHabil(dia, despues);
  if (eraHabil === esHabil) return 0;
  const filas = await db.comunicacion.findMany({
    where: { estado: { in: ESTADOS_ACTIVOS }, fechaSuspensionTermino: null, fechaRadicacion: { lt: dia }, fechaVencimiento: { gte: dia } },
    select: { id: true, fechaVencimiento: true },
  });
  for (const f of filas) {
    await db.comunicacion.update({ where: { id: f.id }, data: { fechaVencimiento: correrDiasHabiles(f.fechaVencimiento!, esHabil ? -1 : 1, despues) } });
  }
  return filas.length;
}

/** Aplica un cambio del calendario y ajusta los términos afectados. Devuelve cuántos términos se corrieron. */
async function conAjuste(fechas: string[], cambio: () => Promise<unknown>): Promise<number> {
  const antes = aCalendario(await leerCalendario());
  await cambio();
  const despues = aCalendario(await leerCalendario());
  let ajustados = 0;
  for (const f of fechas) ajustados += await ajustarTerminos(f, antes, despues);
  return ajustados;
}

const FORMATO_FECHA = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export async function crearDiaNoLaborado(fechaIso: string, motivo: string, habil = false): Promise<number> {
  const m = motivo.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIso)) throw new Error("La fecha no es válida.");
  if (!m) throw new Error(habil ? "Indique el motivo (ej. festivo trasladado por decisión de la entidad)." : "Indique el motivo (ej. día compensado, cierre institucional).");
  const fecha = new Date(`${fechaIso}T00:00:00.000Z`);
  const existe = await db.diaNoLaborado.findUnique({ where: { fecha } });
  if (existe) throw new Error(`El ${fechaIso} ya está registrado en el calendario (${existe.habil ? "día hábil" : "día no laborado"}): elimínelo primero si quiere cambiarlo.`);
  const cal = await getCalendarioLaboral();
  const habilHoy = esDiaHabil(fecha, cal);
  if (habil && habilHoy) throw new Error(`El ${FORMATO_FECHA.format(fecha)} ya es día hábil: solo se declaran hábiles los festivos, fines de semana o días fuera de la jornada.`);
  if (!habil && !habilHoy) throw new Error(`El ${FORMATO_FECHA.format(fecha)} ya no es hábil (festivo, fin de semana o fuera de la jornada): no hace falta registrarlo.`);
  return conAjuste([fechaIso], () => db.diaNoLaborado.create({ data: { fecha, motivo: m, habil } }));
}

export async function cambiarEstadoDiaNoLaborado(id: string, activo: boolean): Promise<number> {
  const dia = await db.diaNoLaborado.findUnique({ where: { id }, select: { fecha: true, activo: true } });
  if (!dia || dia.activo === activo) return 0;
  return conAjuste([dia.fecha.toISOString().slice(0, 10)], () => db.diaNoLaborado.update({ where: { id }, data: { activo } }));
}

export async function eliminarDiaNoLaborado(id: string): Promise<number> {
  const dia = await db.diaNoLaborado.findUnique({ where: { id }, select: { fecha: true } });
  if (!dia) return 0;
  return conAjuste([dia.fecha.toISOString().slice(0, 10)], () => db.diaNoLaborado.delete({ where: { id } }));
}

export function textoAjuste(n: number): string {
  return n > 0 ? ` Se ajustó el vencimiento de ${n} PQRSD o memorando(s) en curso que incluían ese día.` : "";
}

const DIAS_SEMANA_VALIDOS = [0, 1, 2, 3, 4, 5, 6];

export async function actualizarJornada(datos: {
  diasSemana: number[];
  horaInicio: string;
  horaFin: string;
  horaInicioTarde?: string;
  horaFinTarde?: string;
}) {
  const dias = Array.from(new Set(datos.diasSemana)).filter((d) => DIAS_SEMANA_VALIDOS.includes(d)).sort();
  if (dias.length === 0) throw new Error("La jornada debe tener al menos un día laborable.");
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!hora.test(datos.horaInicio) || !hora.test(datos.horaFin)) throw new Error("Las horas deben tener el formato HH:MM.");
  if (datos.horaInicio >= datos.horaFin) throw new Error("La hora de inicio debe ser anterior a la de fin.");

  const it = datos.horaInicioTarde?.trim() || "";
  const ft = datos.horaFinTarde?.trim() || "";
  let inicioTarde: string | null = null;
  let finTarde: string | null = null;
  if (it || ft) {
    if (!hora.test(it) || !hora.test(ft)) throw new Error("Las horas de la jornada de la tarde deben tener el formato HH:MM.");
    if (it >= ft) throw new Error("En la jornada de la tarde, la hora de inicio debe ser anterior a la de fin.");
    if (it < datos.horaFin) throw new Error("La jornada de la tarde debe empezar después de que termine la de la mañana.");
    inicioTarde = it;
    finTarde = ft;
  }

  const campos = {
    jornadaDiasSemana: dias,
    jornadaHoraInicio: datos.horaInicio,
    jornadaHoraFin: datos.horaFin,
    jornadaHoraInicioTarde: inicioTarde,
    jornadaHoraFinTarde: finTarde,
  };
  return db.configuracionSitio.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", ...campos },
    update: campos,
  });
}

export const ETIQUETA_DIA_SEMANA: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  0: "Domingo",
};
export const ORDEN_DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0];
