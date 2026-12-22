import type { CampoVisibilidadModulo } from "@/lib/modulos-visibles";

export type ModuloUsuario = "TRAMITES" | "SGDEA" | "GECON" | "VITAL" | "SINCA" | "NEGOCIOS_VERDES" | "RED_MONITOREO";

export type PestanaFichaUsuario = "datos" | "firma" | "cuenta" | "tramites" | "modulos" | "consulta" | "visitas";

export const MODULOS_USUARIO: { id: ModuloUsuario; nombre: string; corto: string; pestana: PestanaFichaUsuario; campoGlobal: CampoVisibilidadModulo }[] = [
  { id: "TRAMITES", nombre: "Trámites ambientales 2.0", corto: "Trámites 2.0", pestana: "tramites", campoGlobal: "tramitesVisibleFuncionarios" },
  { id: "SGDEA", nombre: "SGDEA", corto: "SGDEA", pestana: "modulos", campoGlobal: "sgdeaVisibleFuncionarios" },
  { id: "GECON", nombre: "GECON — Contratación", corto: "GECON", pestana: "modulos", campoGlobal: "geconVisibleFuncionarios" },
  { id: "VITAL", nombre: "VITAL", corto: "VITAL", pestana: "consulta", campoGlobal: "vitalVisibleFuncionarios" },
  { id: "SINCA", nombre: "SINCA 1.0", corto: "SINCA 1.0", pestana: "consulta", campoGlobal: "sincaVisibleFuncionarios" },
  { id: "NEGOCIOS_VERDES", nombre: "Negocios Verdes", corto: "Negocios Verdes", pestana: "modulos", campoGlobal: "negociosVerdesVisibleFuncionarios" },
  { id: "RED_MONITOREO", nombre: "Red de monitoreo", corto: "Red de monitoreo", pestana: "modulos", campoGlobal: "redMonitoreoVisibleFuncionarios" },
];

export const IDS_MODULOS_USUARIO = MODULOS_USUARIO.map((m) => m.id);

export type ConfiguracionAccesoUsuario = {
  tramites: number;
  rolCorrespondencia: string | null;
  rolesContratacion: string[];
  secciones: string[];
};

export function faltanteModulo(id: ModuloUsuario, c: ConfiguracionAccesoUsuario): string | null {
  switch (id) {
    case "TRAMITES":
      return c.tramites > 0 ? null : "Sin trámites asignados";
    case "SGDEA":
      return c.rolCorrespondencia ? null : "Sin rol en el SGDEA";
    case "GECON":
      return c.rolesContratacion.length > 0 ? null : "Sin rol en GECON";
    case "VITAL":
      return c.secciones.some((s) => s.startsWith("VITAL_")) ? null : "Sin secciones de VITAL";
    case "SINCA":
      return c.secciones.some((s) => s.startsWith("SINCA_")) ? null : "Sin secciones de SINCA 1.0";
    case "RED_MONITOREO":
    case "NEGOCIOS_VERDES":
      // El alcance lo da el perfil (Roles): «Negocios Verdes — Gestión» o «— Configuración».
      return null;
  }
}

/** Roles de GECON que firman o dan visto bueno con su cargo y su identificación (el contratista firma con su contrato). */
const ROLES_GECON_QUE_FIRMAN = new Set([
  "ADMINISTRADOR_CONTRATACION",
  "JEFE_CONTRATACION",
  "FUNCIONARIO_CONTRATACION",
  "JEFE_DEPENDENCIA",
  "SUPERVISOR_INTERVENTOR",
  "SERVIDOR_DESIGNADO",
  "TALENTO_HUMANO",
  "BANCO_PROYECTOS",
  "PRESUPUESTO",
]);

/** Roles de GECON que trabajan sobre su dependencia: sin dependencia en la ficha no ven ni crean nada. */
const ROLES_GECON_CON_DEPENDENCIA = new Set(["UNIDAD_GESTORA", "JEFE_DEPENDENCIA"]);

export type FichaGecon = {
  rol: string;
  rolesContratacion: readonly string[];
  modulosAcceso: readonly string[];
  dependenciaId: string | null;
  denominacionEmpleo: string | null;
  cedulaONit: string | null;
};

/**
 * Lo que le falta a la ficha para que los roles de GECON funcionen. Sale de las pruebas del 4-dic-2026: cuentas con
 * rol pero sin el módulo (no ven GECON), y jefes sin cédula ni cargo (la firma quedó como «Funcionario»).
 */
export function avisosFichaGecon(u: FichaGecon): string[] {
  if (u.rol === "ADMIN" || u.rolesContratacion.length === 0) return [];
  const avisos: string[] = [];
  if (!u.modulosAcceso.includes("GECON")) {
    avisos.push("Tiene roles de GECON, pero el módulo GECON no está habilitado: no lo verá en el menú ni podrá entrar.");
  }
  if (!u.dependenciaId && u.rolesContratacion.some((r) => ROLES_GECON_CON_DEPENDENCIA.has(r))) {
    avisos.push("Su rol de GECON trabaja sobre su dependencia, pero la ficha no tiene dependencia (pestaña Firma).");
  }
  if (u.rolesContratacion.some((r) => ROLES_GECON_QUE_FIRMAN.has(r))) {
    const faltan = [!u.cedulaONit?.trim() && "número de identificación (Datos personales)", !u.denominacionEmpleo?.trim() && "cargo (Firma)"].filter(Boolean);
    if (faltan.length > 0) avisos.push(`Firma en GECON, pero a la ficha le falta ${faltan.join(" y ")}: sus firmas quedarían sin ese dato.`);
  }
  return avisos;
}
