import type { RolContratacion, RolCorrespondencia, SeccionSoloLectura } from "@/generated/prisma/client";
import {
  puedeAccederContratacion,
  puedeAccederCorrespondencia,
  puedeAccederFirmasTramite,
  puedeAccederSeccion,
  puedeAccederSolicitantes,
  puedeAdministrarArchivo,
  puedeAdministrarCatalogoContratacion,
  puedeAdministrarContratacion,
  puedeAprobarEtapaContratacion,
  puedeAsignarFirmantesDocumentoContrato,
  puedeAsignarPersonalContrato,
  puedeCargarTasaRetributiva,
  puedeCrearExpedienteContractual,
  puedeDespachar,
  puedeDistribuir,
  puedeEditarConTrazaDocumentoContrato,
  puedeEditarDatosContrato,
  puedeEditarSinTrazaDocumentoContrato,
  puedeEliminarExpedienteContractual,
  puedeFirmar,
  puedeGestionarContratistas,
  puedeGestionarExpedienteDeDependencia,
  puedeGestionarPeriodosInforme,
  puedeRadicar,
  puedeRegistrarContratistaMinimo,
  puedeResponderComoAsignado,
  puedeSubdistribuirInternamente,
  puedeSubirDocumentoContrato,
  puedeValidarDocumentoContrato,
  puedeVerDocumentoContrato,
  puedeVerExpedienteContractual,
  puedeVerRegistroContratistas,
  puedeVerTableroContratos,
  puedeVerTasaRetributiva,
  type PermisosUsuario,
} from "@/lib/permisos";
import { accedePanelNV, puedeConfigurarNV, puedeGestionarNV } from "@/lib/negocios-verdes-permisos";
import { accedeRedMonitoreo, puedeConstruirRed, puedeDescargarRed, puedeMineriaRed, puedeSincronizarRed, puedeVerTablasRed } from "@/lib/red-monitoreo-permisos";
import type { Accion, Matriz, ModuloPerfil } from "@/lib/perfiles-catalogo";

const USUARIO = "usuario-referencia";
const DEPENDENCIA = "dependencia-referencia";
const EXPEDIENTE = "expediente-referencia";
const CONTRATISTA = "contratista-referencia";

export type RolLegado =
  | { tipo: "ADMIN" }
  | { tipo: "CORRESPONDENCIA"; rol: RolCorrespondencia }
  | { tipo: "CONTRATACION"; rol: RolContratacion }
  | { tipo: "TRAMITES"; nivel: "VER" | "EDITAR" }
  | { tipo: "SECCION"; seccion: SeccionSoloLectura }
  | { tipo: "NEGOCIOS_VERDES"; nivel: "GESTION" | "CONFIGURACION" }
  | { tipo: "RED_MONITOREO"; nivel: "CONSULTA" | "ANALISTA" | "CONSTRUCTOR" | "ADMINISTRADOR" }
  | { tipo: "MEMORANDOS"; nivel?: "ENVIA" | "BORRADORES" }
  | { tipo: "FIRMAS" }
  | { tipo: "TASA_RETRIBUTIVA"; nivel: "CONSULTA" | "CARGA" }
  // Roles de GECON que nacen con la matriz (3-dic-2026): sin regla anterior de la que derivarla.
  | { tipo: "GECON_PROPIO"; rol: RolGeconPropio };

export type RolGeconPropio = "UNIDAD_GESTORA" | "SERVIDOR_DESIGNADO" | "TALENTO_HUMANO" | "BANCO_PROYECTOS" | "PRESUPUESTO" | "CONSULTA" | "TESORERIA" | "OFERENTE";

const POR_TAREA: Matriz = {
  "gecon.acceso": ["LEER"],
  "gecon.tareas": ["LEER"],
  "gecon.expedientes": ["LEER"],
  "gecon.precontractual": ["LEER"],
  "gecon.documentos": ["CREAR"],
};

/** Matrices de los roles nuevos de GECON (trámite de prestación de servicios, Manual A-BS-MA01 y A-BS-PR29). */
export const MATRIZ_GECON_PROPIA: Record<RolGeconPropio, Matriz> = {
  // Proyecta y carga los documentos de su dependencia en las dos etapas y pone al jefe como firmante.
  UNIDAD_GESTORA: {
    "gecon.acceso": ["LEER"],
    "gecon.unidadGestora": ["LEER"],
    "gecon.expedientes": ["LEER"],
    "gecon.precontractual": ["LEER"],
    "gecon.documentos": ["CREAR"],
    "gecon.firmantes": ["ACTUALIZAR"],
    "gecon.tablero": ["LEER"],
  },
  // El «radicador»: verifica el paso 8, reparte, numera el contrato y hace la legalización (RP y garantías). No aprueba
  // etapas ni valida los documentos del expediente, que son del Profesional líder (A-BS-PR29, 22-dic-2026).
  SERVIDOR_DESIGNADO: {
    "gecon.acceso": ["LEER"],
    "gecon.todos": ["LEER"],
    "gecon.expedientes": ["LEER", "CREAR", "ACTUALIZAR"],
    "gecon.precontractual": ["LEER"],
    "gecon.documentos": ["CREAR"],
    "gecon.firmantes": ["ACTUALIZAR"],
    "gecon.contratistas": ["LEER", "CREAR"],
    "gecon.personal": ["ACTUALIZAR"],
    "gecon.tablero": ["LEER"],
  },
  TALENTO_HUMANO: POR_TAREA,
  BANCO_PROYECTOS: POR_TAREA,
  PRESUPUESTO: POR_TAREA,
  // Grupo Tesorería y Cartera (9-dic-2026): ve los contratos con cuentas aprobadas para pago, solo en consulta, y su bandeja.
  TESORERIA: {
    "gecon.acceso": ["LEER"],
    "gecon.tareas": ["LEER"],
    "gecon.expedientes": ["LEER"],
    "gecon.precontractual": ["LEER"],
    "gecon.tesoreria": ["LEER"],
  },
  // Oferente por contratar (23-dic-2026): solo carga sus documentos en la solicitud que lo invitó, mientras dure el
  // acceso. No ve expedientes ni otros módulos; lo que puede tocar lo decide la invitación (permisos.oferenteDeSolicitudes).
  OFERENTE: {
    "gecon.acceso": ["LEER"],
  },
  // Dirección General y Control Interno: ven todo, sin modificar nada.
  CONSULTA: {
    "gecon.acceso": ["LEER"],
    "gecon.todos": ["LEER"],
    "gecon.expedientes": ["LEER"],
    "gecon.precontractual": ["LEER"],
    "gecon.contratistas": ["LEER"],
    "gecon.tablero": ["LEER"],
  },
};

export function permisosDeReferencia(rol: RolLegado): PermisosUsuario {
  const contratacion = rol.tipo === "CONTRATACION" || rol.tipo === "GECON_PROPIO" ? new Set<RolContratacion>([rol.rol]) : new Set<RolContratacion>();
  return {
    esAdmin: rol.tipo === "ADMIN",
    tramites: rol.tipo === "TRAMITES" ? new Map([["tramite-referencia", rol.nivel]]) : new Map(),
    secciones: rol.tipo === "SECCION" ? new Set([rol.seccion]) : new Set(),
    correspondencia: rol.tipo === "CORRESPONDENCIA" ? rol.rol : null,
    dependenciaId: DEPENDENCIA,
    puedeFirmar: true,
    rolesContratacion: contratacion,
    contratistaId: contratacion.has("CONTRATISTA") ? CONTRATISTA : null,
    supervisaExpedientes: contratacion.has("SUPERVISOR_INTERVENTOR") ? new Set([EXPEDIENTE]) : new Set(),
    asignadoExpedientes: contratacion.has("FUNCIONARIO_CONTRATACION") ? new Set([EXPEDIENTE]) : new Set(),
    cargos: new Set(),
    cargosEncargo: new Set(),
    modulos: new Set(["TRAMITES", "SGDEA", "GECON", "VITAL", "SINCA", "NEGOCIOS_VERDES", "RED_MONITOREO"]),
    porPerfil: new Set(rol.tipo === "NEGOCIOS_VERDES" || rol.tipo === "RED_MONITOREO" ? [rol.tipo] : rol.tipo === "GECON_PROPIO" ? ["GECON"] : []),
    // Roles nuevos de GECON: ven el expediente de referencia por su alcance (dependencia o tarea).
    geconTareas: rol.tipo === "GECON_PROPIO" ? new Set([EXPEDIENTE]) : undefined,
    // Negocios Verdes nace por perfil (no tiene rol anterior): su referencia es la propia matriz del perfil.
    matriz:
      rol.tipo === "NEGOCIOS_VERDES"
        ? new Map(Object.entries(matrizNegociosVerdes(rol.nivel)).map(([f, a]) => [f, new Set<string>(a)]))
        : rol.tipo === "RED_MONITOREO"
          ? new Map(Object.entries(MATRIZ_RED_MONITOREO[rol.nivel]).map(([f, a]) => [f, new Set<string>(a)]))
        : rol.tipo === "GECON_PROPIO"
          ? new Map(Object.entries(MATRIZ_GECON_PROPIA[rol.rol]).map(([f, a]) => [f, new Set<string>(a)]))
        : rol.tipo === "TASA_RETRIBUTIVA"
          ? new Map([["tasaRetributiva.consulta", new Set<string>(rol.nivel === "CARGA" ? ["LEER", "ACTUALIZAR"] : ["LEER"])]])
        : rol.tipo === "MEMORANDOS" || rol.tipo === "FIRMAS"
          ? new Map(Object.entries(rol.tipo === "MEMORANDOS" && rol.nivel === "BORRADORES" ? MATRIZ_SOLO_BORRADORES : MATRIZ_PROPIA[rol.tipo]).map(([f, a]) => [f, new Set<string>(a)]))
          : new Map(),
  };
}

export function matrizDesdeReglas(p: PermisosUsuario): Matriz {
  const concede = (funcionalidad: string, accion: string) => p.matriz.get(funcionalidad)?.has(accion) ?? false;
  const expediente = {
    id: EXPEDIENTE,
    contratistaId: CONTRATISTA,
    dependenciaSolicitanteId: DEPENDENCIA,
    etapaActual: "CONTRACTUAL" as const,
    eliminado: false,
    cerrado: false,
  };
  const reparto = [{ usuarioId: USUARIO, dependenciaId: DEPENDENCIA }];
  const editarTramites = p.esAdmin || [...p.tramites.values()].some((n) => n === "EDITAR");

  const reglas: Record<string, Partial<Record<Accion, boolean>>> = {
    "admin.usuarios": { LEER: p.esAdmin, CREAR: p.esAdmin, ACTUALIZAR: p.esAdmin },
    "admin.perfiles": { LEER: p.esAdmin, ACTUALIZAR: p.esAdmin },
    "admin.auditoria": { LEER: p.esAdmin },
    "admin.seguridad": { ACTUALIZAR: p.esAdmin },
    "admin.apariencia": { ACTUALIZAR: p.esAdmin },
    "admin.modulos": { ACTUALIZAR: p.esAdmin },
    "admin.trd": { ACTUALIZAR: p.esAdmin },

    "tramites.expedientes": { LEER: p.esAdmin || p.tramites.size > 0, ACTUALIZAR: editarTramites },
    "tramites.solicitantes": { LEER: puedeAccederSolicitantes(p) },
    "tramites.firmas": { LEER: puedeAccederFirmasTramite(p) },
    "tramites.firmantes": { ACTUALIZAR: p.esAdmin },
    "tramites.planeador": { ACTUALIZAR: p.esAdmin },
    "tramites.formatos-visita": { ACTUALIZAR: p.esAdmin },
    "tasaRetributiva.consulta": { LEER: puedeVerTasaRetributiva(p), ACTUALIZAR: puedeCargarTasaRetributiva(p) },

    "sgdea.bandeja": { LEER: puedeAccederCorrespondencia(p) },
    "sgdea.radicacion": { CREAR: puedeRadicar(p), ACTUALIZAR: puedeDespachar(p) },
    "sgdea.reparto": { ACTUALIZAR: puedeDistribuir(p) },
    "sgdea.reparto-interno": {
      ACTUALIZAR: p.esAdmin || puedeSubdistribuirInternamente(p, USUARIO, { dependenciaDestinoId: DEPENDENCIA }, reparto),
    },
    "sgdea.respuesta": { CREAR: puedeResponderComoAsignado(p, USUARIO, reparto) },
    "sgdea.firma": { ACTUALIZAR: puedeFirmar(p) },
    "sgdea.memorandos": { LEER: puedeAccederCorrespondencia(p), CREAR: puedeAccederCorrespondencia(p) && puedeRadicar(p) },
    "sgdea.expedientes": {
      LEER: puedeAccederCorrespondencia(p),
      CREAR: puedeGestionarExpedienteDeDependencia(p, DEPENDENCIA),
      ACTUALIZAR: puedeGestionarExpedienteDeDependencia(p, DEPENDENCIA),
    },
    "sgdea.archivo": { ACTUALIZAR: puedeAdministrarArchivo(p) },
    "sgdea.configuracion": { ACTUALIZAR: puedeAdministrarArchivo(p) },

    "gecon.acceso": { LEER: puedeAccederContratacion(p) },
    // Los alcances de los roles nuevos de GECON vienen de su propia matriz (concede); los de antes, de sus reglas.
    "gecon.todos": { LEER: puedeAdministrarContratacion(p) || puedeAprobarEtapaContratacion(p) || concede("gecon.todos", "LEER") },
    "gecon.dependencia": { LEER: p.esAdmin || p.rolesContratacion.has("JEFE_DEPENDENCIA") },
    "gecon.unidadGestora": { LEER: p.esAdmin || concede("gecon.unidadGestora", "LEER") },
    "gecon.tareas": { LEER: p.esAdmin || concede("gecon.tareas", "LEER") },
    "gecon.tesoreria": { LEER: p.esAdmin || concede("gecon.tesoreria", "LEER") },
    "gecon.disposicion": { ACTUALIZAR: puedeAdministrarContratacion(p) },
    "gecon.expedientes": {
      LEER: puedeAccederContratacion(p) && puedeVerExpedienteContractual(p, expediente),
      CREAR: puedeCrearExpedienteContractual(p),
      ACTUALIZAR: puedeEditarDatosContrato(p, expediente),
      ELIMINAR: puedeEliminarExpedienteContractual(p),
    },
    "gecon.precontractual": {
      LEER: puedeAccederContratacion(p) && puedeVerDocumentoContrato(p, { ...expediente, etapaActual: "PRECONTRACTUAL" }, "PRECONTRACTUAL"),
    },
    "gecon.etapas": { ACTUALIZAR: puedeAprobarEtapaContratacion(p) },
    "gecon.documentos": {
      CREAR: puedeSubirDocumentoContrato(p, expediente, "CONTRACTUAL"),
      ACTUALIZAR: puedeEditarSinTrazaDocumentoContrato(p) || puedeEditarConTrazaDocumentoContrato(p, expediente, "CONTRACTUAL"),
    },
    "gecon.validacion": { ACTUALIZAR: puedeValidarDocumentoContrato(p, expediente, "PRECONTRACTUAL") },
    "gecon.firmantes": { ACTUALIZAR: puedeAsignarFirmantesDocumentoContrato(p, expediente) },
    "gecon.informes": { ACTUALIZAR: puedeGestionarPeriodosInforme(p, expediente) },
    "gecon.contratistas": {
      LEER: puedeVerRegistroContratistas(p),
      CREAR: puedeRegistrarContratistaMinimo(p),
      ACTUALIZAR: puedeGestionarContratistas(p),
    },
    "gecon.personal": { ACTUALIZAR: puedeAsignarPersonalContrato(p) },
    "gecon.tablero": { LEER: puedeVerTableroContratos(p) },
    "gecon.catalogo": { ACTUALIZAR: puedeAdministrarCatalogoContratacion(p) },
    "gecon.administracion": { ACTUALIZAR: puedeAdministrarContratacion(p) || puedeAprobarEtapaContratacion(p) },

    "vital.solicitudes": { LEER: puedeAccederSeccion(p, "VITAL_BASE") },
    "vital.tablero": { LEER: puedeAccederSeccion(p, "VITAL_DASHBOARD") },
    "sinca.solicitudes": { LEER: puedeAccederSeccion(p, "SINCA_BASE") },
    "sinca.tablero": { LEER: puedeAccederSeccion(p, "SINCA_DASHBOARD") },
    "sinca.mineria": { LEER: puedeAccederSeccion(p, "SINCA_MINERIA") },

    "negociosVerdes.gestion": {
      LEER: accedePanelNV(p),
      CREAR: puedeGestionarNV(p, "CREAR"),
      ACTUALIZAR: puedeGestionarNV(p, "ACTUALIZAR"),
      ELIMINAR: puedeGestionarNV(p, "ELIMINAR"),
    },
    "negociosVerdes.configuracion": { ACTUALIZAR: puedeConfigurarNV(p) },

    "redMonitoreo.consulta": { LEER: accedeRedMonitoreo(p), CREAR: puedeDescargarRed(p) },
    "redMonitoreo.mineria": { LEER: puedeMineriaRed(p) },
    "redMonitoreo.constructor": { LEER: puedeConstruirRed(p) },
    "redMonitoreo.sincronizacion": { ACTUALIZAR: puedeSincronizarRed(p) },
    "redMonitoreo.tablas": { LEER: puedeVerTablasRed(p) },

    // Memorandos y Firmas nacen como roles (antes iban por cargo y por la casilla de la ficha).
    "memorandos.enviar": { CREAR: p.esAdmin || concede("memorandos.enviar", "CREAR") },
    "memorandos.destinatario": { LEER: p.esAdmin || concede("memorandos.destinatario", "LEER") },
    // Restringe (quita el envío): el administrador no lo recibe por serlo.
    "memorandos.borradores": { CREAR: concede("memorandos.borradores", "CREAR") },
    "firmas.firmar": { ACTUALIZAR: p.esAdmin || concede("firmas.firmar", "ACTUALIZAR") },
  };

  const matriz: Matriz = {};
  for (const [clave, acciones] of Object.entries(reglas)) {
    const concedidas = (Object.keys(acciones) as Accion[]).filter((a) => acciones[a]);
    if (concedidas.length > 0) matriz[clave] = concedidas;
  }
  return matriz;
}

export type PerfilSemilla = {
  claveOrigen: string;
  nombre: string;
  modulo: ModuloPerfil;
  descripcion: string;
  rol: RolLegado;
  /** Nombre y descripción con que se crearon antes: si siguen así en la base, se actualizan (nombres del Manual). */
  anterior?: { nombre: string; descripcion: string };
};

export const PERFILES_SEMILLA: readonly PerfilSemilla[] = [
  { claveOrigen: "ADMIN", nombre: "Administrador del sistema", modulo: "GENERAL", descripcion: "Acceso completo a todos los módulos y a la administración.", rol: { tipo: "ADMIN" } },

  { claveOrigen: "TRAMITES:VER", nombre: "Trámites — consulta", modulo: "TRAMITES", descripcion: "Consulta los expedientes de los tipos de trámite habilitados.", rol: { tipo: "TRAMITES", nivel: "VER" } },
  { claveOrigen: "TRAMITES:EDITAR", nombre: "Trámites — gestión", modulo: "TRAMITES", descripcion: "Gestiona los expedientes de los tipos de trámite habilitados.", rol: { tipo: "TRAMITES", nivel: "EDITAR" } },

  { claveOrigen: "SGDEA:OPERADOR_VENTANILLA", nombre: "SGDEA — Operador de ventanilla", modulo: "SGDEA", descripcion: "Radica, reparte y despacha la correspondencia.", rol: { tipo: "CORRESPONDENCIA", rol: "OPERADOR_VENTANILLA" } },
  { claveOrigen: "SGDEA:FUNCIONARIO_DEPENDENCIA", nombre: "SGDEA — Funcionario de dependencia", modulo: "SGDEA", descripcion: "Atiende y proyecta respuesta a lo que se le asigna.", rol: { tipo: "CORRESPONDENCIA", rol: "FUNCIONARIO_DEPENDENCIA" } },
  { claveOrigen: "SGDEA:JEFE_DEPENDENCIA", nombre: "SGDEA — Jefe de dependencia", modulo: "SGDEA", descripcion: "Redistribuye en su oficina y gestiona sus expedientes.", rol: { tipo: "CORRESPONDENCIA", rol: "JEFE_DEPENDENCIA" } },
  { claveOrigen: "SGDEA:ADMIN_ARCHIVO", nombre: "SGDEA — Administrador de archivo", modulo: "SGDEA", descripcion: "Administra TRD, archivo, transferencias y disposición final.", rol: { tipo: "CORRESPONDENCIA", rol: "ADMIN_ARCHIVO" } },

  { claveOrigen: "GECON:ADMINISTRADOR_CONTRATACION", nombre: "GECON — Administrador de contratación", modulo: "GECON", descripcion: "Gestión completa del módulo de contratación.", rol: { tipo: "CONTRATACION", rol: "ADMINISTRADOR_CONTRATACION" } },
  {
    claveOrigen: "GECON:JEFE_CONTRATACION",
    nombre: "GECON — Jefe de la Oficina de Contratación",
    modulo: "GECON",
    descripcion: "Aprueba etapas, certifica el PAA y aprueba los documentos de todos los expedientes.",
    rol: { tipo: "CONTRATACION", rol: "JEFE_CONTRATACION" },
    anterior: { nombre: "GECON — Jefe de contratación", descripcion: "Aprueba etapas y gestiona todos los expedientes." },
  },
  {
    claveOrigen: "GECON:FUNCIONARIO_CONTRATACION",
    nombre: "GECON — Profesional líder",
    modulo: "GECON",
    descripcion: "Abogado de la Oficina de Contratación: gestiona los expedientes que tiene asignados, incluido el análisis del sector.",
    rol: { tipo: "CONTRATACION", rol: "FUNCIONARIO_CONTRATACION" },
    anterior: { nombre: "GECON — Personal de contratación", descripcion: "Gestiona los expedientes que tiene asignados." },
  },
  {
    claveOrigen: "GECON:JEFE_DEPENDENCIA",
    nombre: "GECON — Jefe de dependencia",
    modulo: "GECON",
    descripcion: "Subdirector(a), Secretario(a) General o Jefe de Oficina: consulta, valida y firma los contratos de su dependencia, sus grupos y las dependencias a su cargo.",
    rol: { tipo: "CONTRATACION", rol: "JEFE_DEPENDENCIA" },
    anterior: { nombre: "GECON — Jefe de dependencia", descripcion: "Consulta y valida los contratos de su dependencia." },
  },
  { claveOrigen: "GECON:SUPERVISOR_INTERVENTOR", nombre: "GECON — Supervisor o interventor", modulo: "GECON", descripcion: "Gestiona la ejecución de los contratos que supervisa.", rol: { tipo: "CONTRATACION", rol: "SUPERVISOR_INTERVENTOR" } },
  {
    claveOrigen: "GECON:CONTRATISTA",
    nombre: "GECON — Contratista",
    modulo: "GECON",
    descripcion: "Consulta su contrato y carga sus informes, sin la etapa precontractual. Se combina con otros roles; en su propio contrato solo actúa como contratista.",
    rol: { tipo: "CONTRATACION", rol: "CONTRATISTA" },
    anterior: { nombre: "GECON — Contratista", descripcion: "Consulta su contrato y carga sus informes, sin la etapa precontractual." },
  },
  {
    claveOrigen: "GECON:UNIDAD_GESTORA",
    nombre: "GECON — Unidad Gestora",
    modulo: "GECON",
    descripcion: "Funcionario o contratista de la dependencia donde surge la necesidad: radica la solicitud y carga los documentos de su dependencia y sus grupos, en las dos etapas. No firma por el jefe ni aprueba etapas.",
    rol: { tipo: "GECON_PROPIO", rol: "UNIDAD_GESTORA" },
  },
  {
    claveOrigen: "GECON:SERVIDOR_DESIGNADO",
    nombre: "GECON — Servidor designado de la Oficina de Contratación",
    modulo: "GECON",
    descripcion: "El radicador: verifica el RT, el FO86, la certificación de Talento Humano y la hoja de vida SIGEP (paso 8), acepta o devuelve, reparte al profesional líder, numera el contrato y hace la legalización (RP, memorando y garantías). No aprueba etapas ni valida los documentos del expediente.",
    rol: { tipo: "GECON_PROPIO", rol: "SERVIDOR_DESIGNADO" },
  },
  {
    claveOrigen: "GECON:TALENTO_HUMANO",
    nombre: "GECON — Talento Humano",
    modulo: "GECON",
    descripcion: "Carga y firma la certificación de personal idóneo. Solo ve los expedientes donde tiene o tuvo una tarea.",
    rol: { tipo: "GECON_PROPIO", rol: "TALENTO_HUMANO" },
  },
  {
    claveOrigen: "GECON:BANCO_PROYECTOS",
    nombre: "GECON — Banco de Programas y Proyectos",
    modulo: "GECON",
    descripcion: "ADEI: carga y firma la certificación de registro de proyecto, cuando aplica. Solo ve los expedientes donde tiene o tuvo una tarea.",
    rol: { tipo: "GECON_PROPIO", rol: "BANCO_PROYECTOS" },
  },
  {
    claveOrigen: "GECON:PRESUPUESTO",
    nombre: "GECON — Presupuesto",
    modulo: "GECON",
    descripcion: "Grupo de Presupuesto de la SAF: carga el CDP y el RP que salen de GD. Solo ve los expedientes donde tiene o tuvo una tarea.",
    rol: { tipo: "GECON_PROPIO", rol: "PRESUPUESTO" },
  },
  {
    claveOrigen: "GECON:TESORERIA",
    nombre: "GECON — Tesorería",
    modulo: "GECON",
    descripcion:
      "Grupo Tesorería y Cartera de la SAF: recibe el aviso de cada cuenta aprobada para pago y la ve en «Cuentas por pagar», con la cuenta de cobro, el acta y la certificación bancaria del contratista. Solo consulta; GECON cierra la cuenta cuando SECOP II la marca pagada.",
    rol: { tipo: "GECON_PROPIO", rol: "TESORERIA" },
  },
  {
    claveOrigen: "GECON:OFERENTE",
    nombre: "GECON — Oferente (por contratar)",
    modulo: "GECON",
    descripcion:
      "Cuenta temporal del oferente invitado por la Unidad Gestora: carga sus propios documentos (hoja de vida, educación, experiencia, antecedentes…) en la solicitud que lo invitó, mientras está en preparación o devuelta y por 15 días. No ve nada más. Al contratarse pasa a Contratista.",
    rol: { tipo: "GECON_PROPIO", rol: "OFERENTE" },
  },
  {
    claveOrigen: "GECON:CONSULTA",
    nombre: "GECON — Consulta",
    modulo: "GECON",
    descripcion: "Dirección General y Control Interno: ven todos los contratos y el tablero, sin modificar nada.",
    rol: { tipo: "GECON_PROPIO", rol: "CONSULTA" },
  },

  { claveOrigen: "SECCION:VITAL_BASE", nombre: "VITAL — solicitudes", modulo: "VITAL", descripcion: "Consulta las solicitudes de VITAL.", rol: { tipo: "SECCION", seccion: "VITAL_BASE" } },
  { claveOrigen: "SECCION:VITAL_DASHBOARD", nombre: "VITAL — tablero", modulo: "VITAL", descripcion: "Consulta el tablero de VITAL.", rol: { tipo: "SECCION", seccion: "VITAL_DASHBOARD" } },
  { claveOrigen: "SECCION:SINCA_BASE", nombre: "SINCA 1.0 — solicitudes", modulo: "SINCA", descripcion: "Consulta solicitudes y NIT del histórico.", rol: { tipo: "SECCION", seccion: "SINCA_BASE" } },
  { claveOrigen: "SECCION:SINCA_DASHBOARD", nombre: "SINCA 1.0 — tablero", modulo: "SINCA", descripcion: "Consulta el tablero del histórico.", rol: { tipo: "SECCION", seccion: "SINCA_DASHBOARD" } },
  { claveOrigen: "SECCION:SINCA_MINERIA", nombre: "SINCA 1.0 — minería de datos", modulo: "SINCA", descripcion: "Consulta la minería de datos del histórico.", rol: { tipo: "SECCION", seccion: "SINCA_MINERIA" } },

  {
    claveOrigen: "MEMORANDOS:ENVIA",
    nombre: "Memorandos — envía y recibe",
    modulo: "MEMORANDOS",
    descripcion: "Firma y envía memorandos desde su oficina y aparece como destinatario (PARA), aunque su cargo no sea de los que envían (p. ej. un encargado). No aplica a contratistas.",
    rol: { tipo: "MEMORANDOS" },
  },
  {
    claveOrigen: "MEMORANDOS:SOLO_BORRADORES",
    nombre: "Memorandos — solo borradores",
    modulo: "MEMORANDOS",
    descripcion: "Proyecta borradores de memorando y los pasa a revisión de quien firma en su oficina. No firma ni envía memorandos, aunque su cargo lo permita.",
    rol: { tipo: "MEMORANDOS", nivel: "BORRADORES" },
  },
  {
    claveOrigen: "FIRMAS:FIRMAR",
    nombre: "Firmas — firma electrónica",
    modulo: "FIRMAS",
    descripcion: "Puede firmar electrónicamente. Es la casilla «Acceso a firma» de la ficha: quien tiene este rol la tiene activa y al quitárselo se desactiva.",
    rol: { tipo: "FIRMAS" },
  },
  {
    claveOrigen: "NEGOCIOS_VERDES:GESTION",
    nombre: "Negocios Verdes — Administrador",
    modulo: "NEGOCIOS_VERDES",
    descripcion: "Gestiona negocios, personas, productos, puntajes, importación CSV y tablero. Solo ve este módulo si no tiene otros habilitados.",
    rol: { tipo: "NEGOCIOS_VERDES", nivel: "GESTION" },
  },
  {
    claveOrigen: "NEGOCIOS_VERDES:CONFIGURACION",
    nombre: "Negocios Verdes — Administrador de configuración",
    modulo: "NEGOCIOS_VERDES",
    descripcion: "Lo del administrador más la taxonomía (categorías, subcategorías y actividades) y la apariencia del sitio público.",
    rol: { tipo: "NEGOCIOS_VERDES", nivel: "CONFIGURACION" },
  },
  {
    claveOrigen: "RED_MONITOREO:CONSULTA",
    nombre: "Red de monitoreo — Consulta",
    modulo: "RED_MONITOREO",
    descripcion: "Consulta el tablero y los datos de las estaciones.",
    rol: { tipo: "RED_MONITOREO", nivel: "CONSULTA" },
  },
  {
    claveOrigen: "RED_MONITOREO:ANALISTA",
    nombre: "Red de monitoreo — Analista",
    modulo: "RED_MONITOREO",
    descripcion: "Consulta el tablero y los datos, los descarga y usa la minería de datos.",
    rol: { tipo: "RED_MONITOREO", nivel: "ANALISTA" },
  },
  {
    claveOrigen: "RED_MONITOREO:CONSTRUCTOR",
    nombre: "Red de monitoreo — Constructor de informes",
    modulo: "RED_MONITOREO",
    descripcion: "Consulta y descarga los datos, arma sus propias gráficas, cruza parámetros y los guarda en «Mis informes», que solo ve quien los creó.",
    rol: { tipo: "RED_MONITOREO", nivel: "CONSTRUCTOR" },
  },
  {
    claveOrigen: "RED_MONITOREO:ADMINISTRADOR",
    nombre: "Red de monitoreo — Administrador",
    modulo: "RED_MONITOREO",
    descripcion: "Usa todo el módulo: consulta, descarga, minería de datos, «Mis informes» y sincronización. Es el único rol del módulo que ve los nombres de las tablas y los campos de la base de datos.",
    rol: { tipo: "RED_MONITOREO", nivel: "ADMINISTRADOR" },
  },
  {
    claveOrigen: "TASA_RETRIBUTIVA:CONSULTA",
    nombre: "Tasa retributiva — Consulta",
    modulo: "TASA_RETRIBUTIVA",
    descripcion: "Consulta lo facturado por usuario y por punto de vertimiento, y usa el liquidador. No cambia ningún dato.",
    rol: { tipo: "TASA_RETRIBUTIVA", nivel: "CONSULTA" },
  },
  {
    claveOrigen: "TASA_RETRIBUTIVA:CARGA",
    nombre: "Tasa retributiva — Carga de informes",
    modulo: "TASA_RETRIBUTIVA",
    descripcion: "Consulta la tasa retributiva y carga los informes de cada año.",
    rol: { tipo: "TASA_RETRIBUTIVA", nivel: "CARGA" },
  },
];

const MATRIZ_RED_MONITOREO: Record<"CONSULTA" | "ANALISTA" | "CONSTRUCTOR" | "ADMINISTRADOR", Matriz> = {
  CONSULTA: { "redMonitoreo.consulta": ["LEER"] },
  ANALISTA: { "redMonitoreo.consulta": ["LEER", "CREAR"], "redMonitoreo.mineria": ["LEER"] },
  CONSTRUCTOR: { "redMonitoreo.consulta": ["LEER", "CREAR"], "redMonitoreo.constructor": ["LEER"] },
  ADMINISTRADOR: { "redMonitoreo.consulta": ["LEER", "CREAR"], "redMonitoreo.mineria": ["LEER"], "redMonitoreo.constructor": ["LEER"], "redMonitoreo.sincronizacion": ["ACTUALIZAR"], "redMonitoreo.tablas": ["LEER"] },
};

/** Matriz de los perfiles propios de Memorandos y Firmas (sin rol anterior). */
const MATRIZ_PROPIA: Record<"MEMORANDOS" | "FIRMAS", Matriz> = {
  MEMORANDOS: { "memorandos.enviar": ["CREAR"], "memorandos.destinatario": ["LEER"] },
  FIRMAS: { "firmas.firmar": ["ACTUALIZAR"] },
};

/** Matriz del perfil «Memorandos — solo borradores». */
const MATRIZ_SOLO_BORRADORES: Matriz = { "memorandos.borradores": ["CREAR"] };

/** Matriz de los perfiles propios de Negocios Verdes (módulo nuevo: no hay rol anterior del que derivarla). */
export function matrizNegociosVerdes(nivel: "GESTION" | "CONFIGURACION"): Matriz {
  return {
    "negociosVerdes.gestion": ["LEER", "CREAR", "ACTUALIZAR", "ELIMINAR"],
    ...(nivel === "CONFIGURACION" ? { "negociosVerdes.configuracion": ["ACTUALIZAR"] } : {}),
  };
}

export function matrizSemilla(semilla: PerfilSemilla): Matriz {
  if (semilla.rol.tipo === "GECON_PROPIO") return MATRIZ_GECON_PROPIA[semilla.rol.rol];
  return matrizDesdeReglas(permisosDeReferencia(semilla.rol));
}
