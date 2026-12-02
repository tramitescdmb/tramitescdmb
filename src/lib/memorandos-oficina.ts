import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Oficina y tipo de vinculación para Memorandos: salen SOLO de la ficha del usuario en el SIC
 * (dependencia y denominación del empleo). Memorandos no consulta contratos ni roles de GECON
 * (decisión del usuario, 2-dic-2026).
 */

type PersonaFicha = { denominacionEmpleo?: string | null; dependenciaId?: string | null };

/** Contratista según la ficha: denominación del empleo «Contratista». */
export function esContratistaFicha(u: Pick<PersonaFicha, "denominacionEmpleo">): boolean {
  return u.denominacionEmpleo === "CONTRATISTA";
}

/** Oficina de la persona: la de su ficha. */
export function oficinaFicha(u: Pick<PersonaFicha, "dependenciaId">): string | null {
  return u.dependenciaId ?? null;
}

/** Campos de la ficha que se necesitan para saber la oficina y si es contratista. */
export const SELECT_FICHA_MEMORANDOS = { dependenciaId: true, denominacionEmpleo: true } as const;

export const WHERE_CONTRATISTA_FICHA: Prisma.UsuarioWhereInput = { denominacionEmpleo: "CONTRATISTA" };

/** Lo contrario de WHERE_CONTRATISTA_FICHA, sin descartar a quien no tiene denominación (NULL). */
export const WHERE_NO_CONTRATISTA_FICHA: Prisma.UsuarioWhereInput = {
  OR: [{ denominacionEmpleo: null }, { denominacionEmpleo: { not: "CONTRATISTA" } }],
};

/** Personas con oficina asignada en su ficha. */
export const WHERE_CON_OFICINA_FICHA: Prisma.UsuarioWhereInput = { dependenciaId: { not: null } };

/** Personas de una oficina, según su ficha. */
export function whereDeOficinaFicha(dependenciaId: string): Prisma.UsuarioWhereInput {
  return { dependenciaId };
}

export async function perteneceAOficinaFicha(usuarioId: string, dependenciaId: string): Promise<boolean> {
  return (await db.usuario.count({ where: { id: usuarioId, activo: true, dependenciaId } })) > 0;
}
