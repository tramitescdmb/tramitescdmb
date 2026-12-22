// Quién debe atender el paso en curso de un flujo: para los avisos «paso por vencer» y «paso de flujo asignado».

import { db } from "@/lib/db";
import { rolGeconDeClave } from "@/lib/flujos-roles-gecon";
import type { ObjetivoFlujo } from "@/lib/flujos";

type PasoResponsable = { asignacion: string; cargoClave?: string | null };
type InstanciaResponsable = { asignadoAId: string | null; iniciadoPorId: string | null; ejecuciones: { responsableId: string | null }[] };

/** Responsables personales (no dependencias ni cargos), según la asignación del paso. */
export function responsablesPersonales(paso: PasoResponsable, i: InstanciaResponsable, ctx: ObjetivoFlujo["ctx"]): (string | null | undefined)[] {
  switch (paso.asignacion) {
    case "MANUAL":
      return [i.asignadoAId];
    case "RADICADOR":
      return [ctx.radicadoPorId];
    case "RESPONSABLE_PASO_ANTERIOR":
      return [i.ejecuciones[0]?.responsableId ?? i.iniciadoPorId];
    case "PERSONAL_ASIGNADO":
      return [...(ctx.asignadosIds ?? [])];
    case "SUPERVISOR":
      return [...(ctx.supervisoresIds ?? [])];
    default:
      return [];
  }
}

/** Personas activas con un rol de GECON vigente y el módulo GECON (los pasos «Rol de GECON: …»). */
export async function usuariosConRolGecon(cargoClave: string | null | undefined): Promise<string[]> {
  const rol = rolGeconDeClave(cargoClave);
  if (!rol) return [];
  const filas = await db.usuario.findMany({
    where: {
      activo: true,
      rolesContratacion: { has: rol },
      modulosAcceso: { has: "GECON" },
      OR: [{ rolContratacionVigenteHasta: null }, { rolContratacionVigenteHasta: { gte: new Date() } }],
    },
    select: { id: true },
  });
  return filas.map((f) => f.id);
}

/**
 * Todos los que deben atender el paso: los personales y, en GECON, las personas con el rol del paso (Paso 4, decisión
 * del usuario del 6-dic: «paso por vencer» también para los pasos de un rol). `cache` evita repetir la consulta por rol.
 */
export async function responsablesDelPaso(
  paso: PasoResponsable,
  i: InstanciaResponsable,
  objetivo: Pick<ObjetivoFlujo, "modulo" | "ctx">,
  cache?: Map<string, Promise<string[]>>
): Promise<string[]> {
  const ids = responsablesPersonales(paso, i, objetivo.ctx);
  if (paso.asignacion === "CARGO" && objetivo.modulo === "GECON" && rolGeconDeClave(paso.cargoClave)) {
    const clave = paso.cargoClave!;
    let porRol = cache?.get(clave);
    if (!porRol) {
      porRol = usuariosConRolGecon(clave);
      cache?.set(clave, porRol);
    }
    ids.push(...(await porRol));
  }
  return [...new Set(ids.filter((x): x is string => Boolean(x)))];
}
