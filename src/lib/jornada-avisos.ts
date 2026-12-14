import { esDiaHabil, type CalendarioLaboral } from "@/lib/dias-habiles";

/**
 * Los correos a funcionarios y contratistas (alertas de vencimiento, firmas, asignaciones…) salen solo en días
 * hábiles y dentro de la jornada laboral del Calendario laboral. Lo que se genera fuera de ella queda en la cola y
 * sale al comenzar la siguiente jornada hábil. Los avisos al administrador (fallas, cuentas bloqueadas, correo
 * institucional) y los correos a ciudadanos (radicados, respuestas) salen siempre.
 */
export type JornadaAvisos = {
  cal: CalendarioLaboral;
  inicio: string;
  fin: string;
  inicioTarde?: string | null;
  finTarde?: string | null;
};

/** Texto que deja el resumen diario cuando no sale por estar fuera de la jornada; también marca que quedó pendiente. */
export const AVISOS_FUERA_DE_JORNADA = "Fuera de la jornada laboral: se envía al comenzar la siguiente jornada hábil.";

/** La plataforma trabaja con la hora de Colombia (UTC-5, sin horario de verano). */
const DESFASE_COLOMBIA_MS = 5 * 3_600_000;
const DIA_MS = 86_400_000;

function minutos(h: string | null | undefined): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(h ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

/** Bloques de la jornada en minutos desde la medianoche ([inicio, fin)), en orden. */
export function bloquesJornada(j: Pick<JornadaAvisos, "inicio" | "fin" | "inicioTarde" | "finTarde">): [number, number][] {
  const bloques: [number, number][] = [];
  const a = minutos(j.inicio);
  const b = minutos(j.fin);
  if (!Number.isNaN(a) && !Number.isNaN(b) && b > a) bloques.push([a, b]);
  const c = minutos(j.inicioTarde);
  const d = minutos(j.finTarde);
  if (!Number.isNaN(c) && !Number.isNaN(d) && d > c) bloques.push([c, d]);
  bloques.sort((x, y) => x[0] - y[0]);
  return bloques.length ? bloques : [[8 * 60, 17 * 60]];
}

/**
 * null si `ahora` cae en un día hábil y dentro de un bloque de la jornada; si no, el momento en que comienza el
 * siguiente bloque hábil (por ejemplo, el lunes a las 8:00 para un correo del sábado, o las 2:00 p. m. para uno de
 * las 12:30).
 */
export function aplazarHasta(ahora: Date, j: JornadaAvisos): Date | null {
  const bloques = bloquesJornada(j);
  const local = new Date(ahora.getTime() - DESFASE_COLOMBIA_MS);
  const dia0 = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const minutoActual = local.getUTCHours() * 60 + local.getUTCMinutes();
  for (let i = 0; i <= 400; i++) {
    const dia = new Date(dia0 + i * DIA_MS);
    if (!esDiaHabil(dia, j.cal)) continue;
    for (const [desde, hasta] of bloques) {
      if (i === 0 && minutoActual >= hasta) continue;
      if (i === 0 && minutoActual >= desde) return null;
      return new Date(dia.getTime() + desde * 60_000 + DESFASE_COLOMBIA_MS);
    }
  }
  return null;
}
