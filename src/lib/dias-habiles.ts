export type CalendarioLaboral = {
  /** Días que no cuentan aunque sean hábiles (días no laborados de la entidad). */
  diasNoLaborables?: Set<string>;
  /** Días que cuentan aunque sean festivos o fin de semana (días hábiles por decisión de la entidad). */
  diasHabiles?: Set<string>;
  diasSemana?: number[];
};

const DIAS_SEMANA_DEFECTO = [1, 2, 3, 4, 5];

function minutosDeHora(h: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(h);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export function horasDeJornada(j: {
  inicio: string;
  fin: string;
  inicioTarde?: string | null;
  finTarde?: string | null;
}): number {
  const a = minutosDeHora(j.inicio);
  const b = minutosDeHora(j.fin);
  let total = Number.isNaN(a) || Number.isNaN(b) || b <= a ? 0 : b - a;
  if (j.inicioTarde && j.finTarde) {
    const c = minutosDeHora(j.inicioTarde);
    const d = minutosDeHora(j.finTarde);
    if (!Number.isNaN(c) && !Number.isNaN(d) && d > c) total += d - c;
  }
  return Math.round((total / 60) * 100) / 100;
}

function iso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function fechaUTC(anio: number, mesBase0: number, dia: number): Date {
  return new Date(Date.UTC(anio, mesBase0, dia));
}

function domingoPascua(anio: number): Date {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fechaUTC(anio, mes - 1, dia);
}

function sumarDias(fecha: Date, n: number): Date {
  return new Date(fecha.getTime() + n * 86_400_000);
}

function lunesSiguiente(fecha: Date): Date {
  const dow = fecha.getUTCDay();
  if (dow === 1) return fecha;
  const dias = dow === 0 ? 1 : 8 - dow;
  return sumarDias(fecha, dias);
}

export type FestivoColombia = { fecha: string; nombre: string };

/** Primer año del festivo de la Virgen de Chiquinquirá (Ley 2578 de 2026, art. 6; se corre al lunes por la Ley 51 de 1983). */
export const ANIO_INICIO_FESTIVO_CHIQUINQUIRA = 2026;

/**
 * Festivos de ley de Colombia de un año, en orden de fecha y con su nombre: los de fecha fija, los que la
 * Ley 51 de 1983 (Ley Emiliani) corre al lunes siguiente y los que dependen de la Pascua.
 */
export function festivosColombiaDetalle(anio: number): FestivoColombia[] {
  const fijos: [Date, string][] = [
    [fechaUTC(anio, 0, 1), "Año Nuevo"],
    [fechaUTC(anio, 4, 1), "Día del Trabajo"],
    [fechaUTC(anio, 6, 20), "Día de la Independencia"],
    [fechaUTC(anio, 7, 7), "Batalla de Boyacá"],
    [fechaUTC(anio, 11, 8), "Inmaculada Concepción"],
    [fechaUTC(anio, 11, 25), "Navidad"],
  ];
  const trasladables: [Date, string][] = [
    [fechaUTC(anio, 0, 6), "Reyes Magos"],
    [fechaUTC(anio, 2, 19), "San José"],
    [fechaUTC(anio, 5, 29), "San Pedro y San Pablo"],
    ...(anio >= ANIO_INICIO_FESTIVO_CHIQUINQUIRA ? ([[fechaUTC(anio, 6, 9), "Virgen de Chiquinquirá"]] as [Date, string][]) : []),
    [fechaUTC(anio, 7, 15), "Asunción de la Virgen"],
    [fechaUTC(anio, 9, 12), "Día de la Raza"],
    [fechaUTC(anio, 10, 1), "Todos los Santos"],
    [fechaUTC(anio, 10, 11), "Independencia de Cartagena"],
  ];

  const pascua = domingoPascua(anio);
  const deLaPascua: [Date, string][] = [
    [sumarDias(pascua, -3), "Jueves Santo"],
    [sumarDias(pascua, -2), "Viernes Santo"],
    [lunesSiguiente(sumarDias(pascua, 43)), "Ascensión del Señor"],
    [lunesSiguiente(sumarDias(pascua, 64)), "Corpus Christi"],
    [lunesSiguiente(sumarDias(pascua, 71)), "Sagrado Corazón"],
  ];

  const todos: [Date, string][] = [...fijos, ...trasladables.map(([f, n]): [Date, string] => [lunesSiguiente(f), n]), ...deLaPascua];
  return todos.map(([f, nombre]) => ({ fecha: iso(f), nombre })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

const festivosPorAnio = new Map<number, Set<string>>();

export function festivosColombia(anio: number): Set<string> {
  let festivos = festivosPorAnio.get(anio);
  if (!festivos) {
    festivos = new Set(festivosColombiaDetalle(anio).map((f) => f.fecha));
    festivosPorAnio.set(anio, festivos);
  }
  return festivos;
}

export function esFinDeSemana(fecha: Date): boolean {
  const dow = fecha.getUTCDay();
  return dow === 0 || dow === 6;
}

export function esFestivo(fecha: Date): boolean {
  return festivosColombia(fecha.getUTCFullYear()).has(iso(fecha));
}

export function esDiaHabil(fecha: Date, cal?: CalendarioLaboral): boolean {
  if (cal?.diasHabiles?.has(iso(fecha))) return true;
  const laborables = cal?.diasSemana?.length ? cal.diasSemana : DIAS_SEMANA_DEFECTO;
  if (!laborables.includes(fecha.getUTCDay())) return false;
  if (esFestivo(fecha)) return false;
  if (cal?.diasNoLaborables?.has(iso(fecha))) return false;
  return true;
}

export function sumarDiasHabiles(desde: Date, n: number, cal?: CalendarioLaboral): Date {
  let cursor = fechaUTC(desde.getUTCFullYear(), desde.getUTCMonth(), desde.getUTCDate());
  let restantes = n;
  while (restantes > 0) {
    cursor = sumarDias(cursor, 1);
    if (esDiaHabil(cursor, cal)) restantes--;
  }
  return cursor;
}

export function diasHabilesEntre(inicio: Date, fin: Date, cal?: CalendarioLaboral): number {
  if (fin <= inicio) return 0;
  let cursor = fechaUTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), inicio.getUTCDate());
  const objetivo = iso(fechaUTC(fin.getUTCFullYear(), fin.getUTCMonth(), fin.getUTCDate()));
  let contador = 0;
  while (iso(cursor) !== objetivo) {
    cursor = sumarDias(cursor, 1);
    if (esDiaHabil(cursor, cal)) contador++;
  }
  return contador;
}

/**
 * Corre una fecha `n` días hábiles hacia adelante (n > 0) o hacia atrás (n < 0) y conserva su hora. Sirve para
 * ajustar un término ya calculado cuando cambia el calendario (un día pasa a hábil o a no laborado).
 */
export function correrDiasHabiles(fecha: Date, n: number, cal?: CalendarioLaboral): Date {
  const dia = fechaUTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate());
  const hora = fecha.getTime() - dia.getTime();
  let cursor = dia;
  let restantes = Math.abs(n);
  const paso = n < 0 ? -1 : 1;
  while (restantes > 0) {
    cursor = sumarDias(cursor, paso);
    if (esDiaHabil(cursor, cal)) restantes--;
  }
  return new Date(cursor.getTime() + hora);
}
