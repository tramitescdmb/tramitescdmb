import type { Prisma } from "@/generated/prisma/client";

/**
 * Los memorandos (comunicaciones tipo INTERNA) son un módulo aparte, con sus propios expedientes en
 * /memorandos/expedientes: el SGDEA (gestión documental) no los lista, no los cuenta, no los archiva ni
 * los transfiere. Los registros se conservan tal cual en la base (firmas intactas); este filtro solo los
 * deja fuera de toda consulta del SGDEA.
 */
export const SIN_MEMORANDOS = { tipo: { not: "INTERNA" } } satisfies Prisma.ComunicacionWhereInput;

export const MENSAJE_MEMORANDO_FUERA_DEL_SGDEA =
  "Los memorandos se gestionan y se archivan en su propio módulo (Memorandos › Expedientes), no en el SGDEA.";
