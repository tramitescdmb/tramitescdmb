import { CLAVES_DENOMINACION_EMPLEO, esCargoDePlanta } from "@/lib/denominacion-empleo";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Oficina y condición de contratista de una persona, tomadas solo de su ficha de usuario.
 *
 * GECON es un módulo aparte: Memorandos, Trámites y las firmas de los demás módulos no leen sus
 * contratos ni sus contratistas. La oficina de un contratista es la dependencia de su ficha.
 */

const NO_PLANTA = CLAVES_DENOMINACION_EMPLEO.filter((c) => !esCargoDePlanta(c));
const CARGOS_PLANTA = CLAVES_DENOMINACION_EMPLEO.filter((c) => esCargoDePlanta(c));

/**
 * Persona que el sistema trata como contratista: su ficha dice «Contratista», o su perfil tiene el
 * rol Contratista y su ficha NO tiene un cargo de planta. El cargo de planta manda.
 */
export function esContratistaPersona(u: { denominacionEmpleo?: string | null; rolesContratacion?: readonly string[] | null }): boolean {
  if (u.denominacionEmpleo === "CONTRATISTA") return true;
  return Boolean(u.rolesContratacion?.includes("CONTRATISTA")) && !esCargoDePlanta(u.denominacionEmpleo);
}

/** Lo mismo que esContratistaPersona, como filtro de consulta. */
export const WHERE_ES_CONTRATISTA: Prisma.UsuarioWhereInput = {
  OR: [
    { denominacionEmpleo: "CONTRATISTA" },
    { AND: [{ rolesContratacion: { has: "CONTRATISTA" } }, { OR: [{ denominacionEmpleo: null }, { denominacionEmpleo: { in: NO_PLANTA } }] }] },
  ],
};

/**
 * Lo contrario de WHERE_ES_CONTRATISTA. No se usa `NOT: WHERE_ES_CONTRATISTA` porque en SQL
 * `NOT (denominacionEmpleo = 'CONTRATISTA')` descarta a quien no tiene denominación en su ficha (NULL).
 */
export const WHERE_NO_ES_CONTRATISTA: Prisma.UsuarioWhereInput = {
  AND: [
    { OR: [{ denominacionEmpleo: null }, { denominacionEmpleo: { not: "CONTRATISTA" } }] },
    { OR: [{ NOT: { rolesContratacion: { has: "CONTRATISTA" } } }, { denominacionEmpleo: { in: CARGOS_PLANTA } }] },
  ],
};

/** Personas de una oficina: las que tienen esa dependencia en su ficha (planta o contratistas). */
export function whereUsuariosDeOficina(dependenciaId: string): Prisma.UsuarioWhereInput {
  return { dependenciaId };
}

/** Personas que pertenecen a alguna oficina: las que tienen dependencia en su ficha. */
export function whereUsuariosConOficina(): Prisma.UsuarioWhereInput {
  return { dependenciaId: { not: null } };
}

export async function usuarioPerteneceAOficina(usuarioId: string, dependenciaId: string): Promise<boolean> {
  const n = await db.usuario.count({ where: { id: usuarioId, activo: true, dependenciaId } });
  return n > 0;
}

/** Campos de la ficha para calcular la oficina con `oficinaDeUsuario`. */
export function selectOficina() {
  return { dependenciaId: true, denominacionEmpleo: true, rolesContratacion: true } satisfies Prisma.UsuarioSelect;
}

/** Oficina de la persona: la dependencia de su ficha. */
export function oficinaDeUsuario(u: { dependenciaId: string | null }): string | null {
  return u.dependenciaId;
}
