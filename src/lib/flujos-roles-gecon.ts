import type { RolContratacion } from "@/generated/prisma/client";
import { ETIQUETA_ROL_CONTRATACION } from "@/lib/contratacion-etiquetas";

/**
 * Responsables de paso por rol de GECON (A-BS-PR29: Jefe de la Oficina de Contratación, servidor designado,
 * Presupuesto…). Se guardan como un cargo con prefijo, «GECON:<ROL>», para no cambiar el esquema: el paso
 * sigue siendo de tipo «un cargo» y el motor lo resuelve con los roles de GECON del usuario.
 */
export const PREFIJO_ROL_GECON = "GECON:";

/** Roles que tiene sentido poner a cargo de un paso (no Contratista ni Consulta). */
export const ROLES_GECON_RESPONSABLES: RolContratacion[] = [
  "JEFE_CONTRATACION",
  "SERVIDOR_DESIGNADO",
  "FUNCIONARIO_CONTRATACION",
  "ADMINISTRADOR_CONTRATACION",
  "PRESUPUESTO",
  "TESORERIA",
  "TALENTO_HUMANO",
  "BANCO_PROYECTOS",
  "UNIDAD_GESTORA",
  "JEFE_DEPENDENCIA",
  "SUPERVISOR_INTERVENTOR",
];

export function claveRolGecon(rol: RolContratacion): string {
  return `${PREFIJO_ROL_GECON}${rol}`;
}

export function rolGeconDeClave(clave: string | null | undefined): RolContratacion | null {
  if (!clave?.startsWith(PREFIJO_ROL_GECON)) return null;
  const rol = clave.slice(PREFIJO_ROL_GECON.length) as RolContratacion;
  return ROLES_GECON_RESPONSABLES.includes(rol) ? rol : null;
}

/** Texto para mostrar el cargo de un paso: «Rol de GECON: Presupuesto» o el nombre del cargo tal cual. */
export function etiquetaCargoClave(clave: string): string {
  const rol = rolGeconDeClave(clave);
  return rol ? `Rol de GECON: ${ETIQUETA_ROL_CONTRATACION[rol]}` : clave;
}

/** Cargos del usuario más un «GECON:<ROL>» por cada rol de GECON vigente, para resolver pasos de ese módulo. */
export function cargosConRolesGecon(cargos: Iterable<string>, roles: Iterable<RolContratacion>): Set<string> {
  const todos = new Set(cargos);
  for (const r of roles) todos.add(claveRolGecon(r));
  return todos;
}
