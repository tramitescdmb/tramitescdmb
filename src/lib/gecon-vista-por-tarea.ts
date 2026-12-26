/**
 * GECON · Vista reducida del expediente para quien lo ve solo por una tarea (decisión del usuario, 26-dic-2026).
 *
 * Talento Humano, Banco de Programas y Proyectos, Presupuesto y Tesorería no necesitan toda la solicitud: ven los datos
 * básicos, el paso que les toca y, en Precontractual, solo los documentos de su parte del A-BS-FO80 (los que cargan y
 * los que reciben para hacer lo suyo, según el A-BS-PR29). Los documentos del oferente no los ven. Lo que cargaron y lo
 * que les piden firmar lo siguen viendo. Archivo puro: la regla de quién ve solo por tarea está en permisos.ts.
 */
import type { RolContratacion } from "@/generated/prisma/client";
import { numeroFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";

/** N.º del A-BS-FO80 que son de la parte de cada rol por tarea. */
export const FO80_DE_LA_PARTE: Readonly<Partial<Record<RolContratacion, readonly number[]>>> = {
  // A-BS-PR29, act. 1 y 2: recibe la solicitud de personal idóneo (FO86) y expide la certificación. N.º 38: afiliación ARL.
  TALENTO_HUMANO: [5, 6, 38],
  // Act. 3: la certificación de registro del proyecto.
  BANCO_PROYECTOS: [3],
  // Act. 6 y 9: recibe la solicitud del PAA y del CDP y el certificado del PAA, y expide el CDP. Act. 23 y 24: el memorando
  // de la solicitud del registro presupuestal y el RP.
  PRESUPUESTO: [7, 8, 9, 35, 36],
  // La certificación de la cuenta bancaria del oferente, para pagar.
  TESORERIA: [42],
};

/** El documento es de la parte de alguno de estos roles. Sin número del A-BS-FO80, no lo es. */
export function esFo80DeSusRoles(roles: readonly RolContratacion[], requisito: RequisitoOrdenableFo80 | null): boolean {
  if (!requisito) return false;
  const n = numeroFo80(requisito);
  if (n === null) return false;
  return roles.some((r) => FO80_DE_LA_PARTE[r]?.includes(n));
}

export const TEXTO_VISTA_POR_TAREA =
  "Ve este expediente por la tarea que le corresponde: aquí están los datos básicos, su paso y los documentos de su parte. El resto del expediente lo gestiona la Oficina de Contratación.";

/** Lo que hace falta del requisito para saber su n.º del A-BS-FO80. */
export const SELECT_REQUISITO_FO80 = { nombre: true, etapa: true, orden: true, codigoFormato: true, causalContratacionDirecta: true } as const;
