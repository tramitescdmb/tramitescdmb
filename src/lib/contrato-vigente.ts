import { CLAVES_DENOMINACION_EMPLEO, esCargoDePlanta } from "@/lib/denominacion-empleo";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fechaArchivoColombia } from "@/lib/fecha";

/**
 * Contrato vigente en GECON: el expediente contractual no está eliminado, está en la etapa
 * contractual, no está cerrado y hoy (fecha de Colombia) cae entre su fecha de inicio y su fecha de fin. Un contrato
 * sin alguna de las dos fechas no cuenta: sin ellas no se sabe si está en ejecución.
 *
 * Es la regla para decidir si un contratista firma con cargo y dependencia, si se cuenta en una
 * oficina (delegar memorandos, proyectó o revisó) y si recibe los memorandos masivos a contratistas.
 * Quien no tiene contrato vigente (por ejemplo, quien firma su propuesta en la etapa
 * precontractual) firma solo con su nombre e identificación y no pertenece a ninguna oficina.
 */
export function hoyParaVigencia(ahora: Date = new Date()): Date {
  return new Date(`${fechaArchivoColombia(ahora)}T00:00:00Z`);
}

export function whereContratoVigente(hoy: Date = hoyParaVigencia()): Prisma.ExpedienteContractualWhereInput {
  return {
    eliminado: false,
    etapaActual: "CONTRACTUAL",
    cerrado: false,
    fechaInicio: { lte: hoy },
    fechaFinEstimada: { gte: hoy },
  };
}

const NO_PLANTA = CLAVES_DENOMINACION_EMPLEO.filter((c) => !esCargoDePlanta(c));
const CARGOS_PLANTA = CLAVES_DENOMINACION_EMPLEO.filter((c) => esCargoDePlanta(c));

/**
 * Persona que el sistema trata como contratista: su ficha dice «Contratista», o tiene el rol
 * Contratista de GECON y su ficha NO tiene un cargo de planta. El cargo de planta manda: un
 * funcionario que antes fue contratista y conserva el rol viejo sigue siendo de planta.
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
 * `NOT (denominacionEmpleo = 'CONTRATISTA')` descarta a quien no tiene denominación en su ficha (NULL):
 * esos funcionarios quedaban fuera de «planta» (memorandos masivos, personas de una oficina).
 */
export const WHERE_NO_ES_CONTRATISTA: Prisma.UsuarioWhereInput = {
  AND: [
    { OR: [{ denominacionEmpleo: null }, { denominacionEmpleo: { not: "CONTRATISTA" } }] },
    { OR: [{ NOT: { rolesContratacion: { has: "CONTRATISTA" } } }, { denominacionEmpleo: { in: CARGOS_PLANTA } }] },
  ],
};

export function whereUsuarioConContratoVigente(hoy: Date = hoyParaVigencia(), dependenciaId?: string): Prisma.UsuarioWhereInput {
  return {
    contratista: {
      expedientes: { some: { ...whereContratoVigente(hoy), ...(dependenciaId ? { dependenciaSolicitanteId: dependenciaId } : {}) } },
    },
  };
}

/**
 * Personas de una oficina: los funcionarios de planta asignados a ella y los contratistas con un
 * contrato vigente cuya dependencia solicitante es esa oficina. Un contratista sin contrato vigente
 * no está en ninguna oficina, aunque su ficha tenga una dependencia asignada.
 */
export function whereUsuariosDeOficina(dependenciaId: string, hoy: Date = hoyParaVigencia()): Prisma.UsuarioWhereInput {
  return {
    OR: [
      { AND: [{ dependenciaId }, WHERE_NO_ES_CONTRATISTA] },
      { AND: [WHERE_ES_CONTRATISTA, whereUsuarioConContratoVigente(hoy, dependenciaId)] },
    ],
  };
}

export type ContratoVigente = { expedienteId: string; dependenciaId: string; dependencia: string };

/**
 * Contrato vigente de un contratista. Si se indica el expediente del documento que firma y ese
 * contrato está vigente, se usa ese; si no, el vigente que empezó más recientemente.
 */
export async function contratoVigenteDeContratista(
  contratistaId: string | null | undefined,
  opciones: { expedientePreferidoId?: string | null; hoy?: Date } = {},
): Promise<ContratoVigente | null> {
  if (!contratistaId) return null;
  const filas = await db.expedienteContractual.findMany({
    where: { contratistaId, ...whereContratoVigente(opciones.hoy ?? hoyParaVigencia()) },
    orderBy: [{ fechaInicio: "desc" }, { createdAt: "desc" }],
    take: 10,
    select: { id: true, dependenciaSolicitanteId: true, dependenciaSolicitante: { select: { nombre: true } } },
  });
  const elegido = filas.find((f) => f.id === opciones.expedientePreferidoId) ?? filas[0];
  return elegido ? { expedienteId: elegido.id, dependenciaId: elegido.dependenciaSolicitanteId, dependencia: elegido.dependenciaSolicitante.nombre } : null;
}

export async function usuarioPerteneceAOficina(usuarioId: string, dependenciaId: string, hoy: Date = hoyParaVigencia()): Promise<boolean> {
  const n = await db.usuario.count({ where: { AND: [{ id: usuarioId, activo: true }, whereUsuariosDeOficina(dependenciaId, hoy)] } });
  return n > 0;
}

/** Campos para calcular la oficina de una persona con `oficinaDeUsuario` (incluye su contrato vigente). */
export function selectOficina(hoy: Date = hoyParaVigencia()) {
  return {
    dependenciaId: true,
    denominacionEmpleo: true,
    rolesContratacion: true,
    contratista: {
      select: {
        expedientes: {
          where: whereContratoVigente(hoy),
          orderBy: [{ fechaInicio: "desc" as const }],
          take: 1,
          select: { dependenciaSolicitanteId: true },
        },
      },
    },
  } satisfies Prisma.UsuarioSelect;
}

type PersonaConOficina = {
  dependenciaId: string | null;
  denominacionEmpleo: string | null;
  rolesContratacion: readonly string[];
  contratista: { expedientes: { dependenciaSolicitanteId: string }[] } | null;
};

/** Oficina de la persona: la de su ficha si es de planta; la de su contrato vigente si es contratista (o ninguna). */
export function oficinaDeUsuario(u: PersonaConOficina): string | null {
  if (!esContratistaPersona(u)) return u.dependenciaId;
  return u.contratista?.expedientes[0]?.dependenciaSolicitanteId ?? null;
}

/** Personas activas que pertenecen a alguna oficina: planta con dependencia y contratistas con contrato vigente. */
export function whereUsuariosConOficina(hoy: Date = hoyParaVigencia()): Prisma.UsuarioWhereInput {
  return {
    OR: [
      { AND: [{ dependenciaId: { not: null } }, WHERE_NO_ES_CONTRATISTA] },
      { AND: [WHERE_ES_CONTRATISTA, whereUsuarioConContratoVigente(hoy)] },
    ],
  };
}
