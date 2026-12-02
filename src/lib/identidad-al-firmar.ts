import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { cargoDelFirmante, esContratista, type ModuloFirma } from "@/lib/jerarquia-firma";
import { contratoVigenteDeContratista } from "@/lib/contrato-vigente";

/**
 * Cargo, acto administrativo y dependencia que quedan congelados en cada firma (o visto bueno).
 *
 * - Funcionario de planta, y contratista en Trámites o SGDEA/Memorandos: su cargo y la dependencia
 *   de su ficha. Fuera de GECON no se consultan contratos (GECON es un módulo aparte).
 * - Contratista en un documento de GECON con contrato vigente: su cargo y la dependencia solicitante
 *   del contrato.
 * - Contratista en GECON sin contrato vigente (p. ej. quien firma su propuesta en la etapa
 *   precontractual): sin cargo ni dependencia. Se guardan como cadena vacía para que el renderizado no recurra al
 *   cargo o la dependencia actuales del usuario (null queda para filas anteriores a esta regla).
 */
export type IdentidadAlFirmar = {
  cargoAlFirmar: string;
  actoAdministrativoAlFirmar: string | null;
  dependenciaAlFirmar: string;
};

export const SELECT_IDENTIDAD_AL_FIRMAR = {
  id: true,
  denominacionEmpleo: true,
  denominacionComplemento: true,
  denominacionEncargo: true,
  sexo: true,
  rolesContratacion: true,
  actoAdministrativoCargo: true,
  dependencia: { select: { nombre: true } },
} as const satisfies Prisma.UsuarioSelect;

type UsuarioIdentidad = Prisma.UsuarioGetPayload<{ select: typeof SELECT_IDENTIDAD_AL_FIRMAR }>;

export type OpcionesIdentidad = {
  supervisaElExpediente?: boolean;
  /** Expediente contractual del documento que se firma, para preferir ese contrato si está vigente. */
  expedienteContractualId?: string | null;
  hoy?: Date;
};

export async function calcularIdentidadAlFirmar(u: UsuarioIdentidad, modulo: ModuloFirma, opciones: OpcionesIdentidad = {}): Promise<IdentidadAlFirmar> {
  if (modulo === "GECON" && esContratista(u)) {
    const contratista = await db.contratista.findUnique({ where: { usuarioId: u.id }, select: { id: true } });
    const vigente = await contratoVigenteDeContratista(contratista?.id, { expedientePreferidoId: opciones.expedienteContractualId, hoy: opciones.hoy });
    if (!vigente) return { cargoAlFirmar: "", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "" };
    return {
      cargoAlFirmar: cargoDelFirmante({ ...u, supervisaElExpediente: opciones.supervisaElExpediente ?? false }, modulo),
      actoAdministrativoAlFirmar: u.actoAdministrativoCargo?.trim() || null,
      dependenciaAlFirmar: vigente.dependencia,
    };
  }
  return {
    cargoAlFirmar: cargoDelFirmante({ ...u, supervisaElExpediente: opciones.supervisaElExpediente ?? false }, modulo),
    actoAdministrativoAlFirmar: u.actoAdministrativoCargo?.trim() || null,
    dependenciaAlFirmar: u.dependencia?.nombre ?? "",
  };
}

export async function identidadAlFirmar(
  usuarioId: string,
  modulo: ModuloFirma,
  opciones: OpcionesIdentidad = {},
  cliente: Pick<Prisma.TransactionClient, "usuario"> = db,
): Promise<IdentidadAlFirmar> {
  const u = await cliente.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_IDENTIDAD_AL_FIRMAR });
  if (!u) return { cargoAlFirmar: "Funcionario", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "" };
  return calcularIdentidadAlFirmar(u, modulo, opciones);
}

/**
 * Cargo o dependencia para mostrar a partir del valor congelado: cadena vacía = firmó sin ese dato;
 * null = firma anterior a esta regla, se usa el valor actual del usuario.
 */
export function valorCongelado(congelado: string | null | undefined, actual: () => string | null): string | null {
  if (congelado === "") return null;
  return congelado ?? actual();
}
