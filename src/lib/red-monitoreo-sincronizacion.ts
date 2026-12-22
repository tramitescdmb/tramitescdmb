import { db } from "@/lib/db";

export type Corrida = { id: string; solicitadoPor: string | null; iniciadoEn: Date | null; terminadoEn: Date | null; error: string | null };

const MINUTO = 60_000;
export const ESPERA_MINUTOS = 60;
export const HORA_DIARIA = 5;
export const MAX_FALLOS_DIARIOS = 3;

export function inicioDelDia(ahora: Date): Date {
  const bogota = new Date(ahora.getTime() - 5 * 60 * MINUTO);
  const corte = Date.UTC(bogota.getUTCFullYear(), bogota.getUTCMonth(), bogota.getUTCDate(), HORA_DIARIA + 5);
  return new Date(corte > ahora.getTime() ? corte - 24 * 60 * MINUTO : corte);
}

export function enCurso(c: Corrida, ahora: Date): boolean {
  return c.iniciadoEn !== null && c.terminadoEn === null && ahora.getTime() - c.iniciadoEn.getTime() < ESPERA_MINUTOS * MINUTO;
}

export function siguienteTurno(corridas: Corrida[], ahora: Date): { tipo: "solicitada"; id: string } | { tipo: "programada" } | null {
  if (corridas.some((c) => enCurso(c, ahora))) return null;
  const solicitada = corridas.find((c) => c.iniciadoEn === null && c.terminadoEn === null);
  if (solicitada) return { tipo: "solicitada", id: solicitada.id };
  const corte = inicioDelDia(ahora);
  const deHoy = corridas.filter((c) => c.iniciadoEn !== null && c.iniciadoEn >= corte && c.terminadoEn !== null);
  const lista = deHoy.some((c) => c.error === null) || deHoy.length >= MAX_FALLOS_DIARIOS;
  const reciente = corridas.some((c) => c.iniciadoEn !== null && ahora.getTime() - c.iniciadoEn.getTime() < ESPERA_MINUTOS * MINUTO);
  return lista || reciente ? null : { tipo: "programada" };
}

const CAMPOS = { id: true, solicitadoEn: true, solicitadoPor: true, iniciadoEn: true, terminadoEn: true, error: true, estaciones: true, datos: true, rechazados: true } as const;

export function corridasRecientes(cuantas = 30) {
  return db.monitoreoSincronizacion.findMany({ orderBy: { solicitadoEn: "desc" }, take: cuantas, select: CAMPOS });
}

export async function tomarTurno(ahora = new Date()): Promise<string | null> {
  const turno = siguienteTurno(await corridasRecientes(), ahora);
  if (!turno) return null;
  if (turno.tipo === "programada") return (await db.monitoreoSincronizacion.create({ data: { iniciadoEn: ahora } })).id;
  const tomada = await db.monitoreoSincronizacion.updateMany({ where: { id: turno.id, iniciadoEn: null }, data: { iniciadoEn: ahora } });
  return tomada.count === 1 ? turno.id : null;
}

export async function solicitarSincronizacion(nombre: string, ahora = new Date()): Promise<boolean> {
  const corridas = await corridasRecientes();
  if (corridas.some((c) => enCurso(c, ahora) || (c.iniciadoEn === null && c.terminadoEn === null))) return false;
  await db.monitoreoSincronizacion.create({ data: { solicitadoPor: nombre } });
  return true;
}
