import { cache } from "react";
import { esFo80DeSusRoles } from "@/lib/gecon-vista-por-tarea";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { db } from "@/lib/db";
import type { NivelAccesoTramite, SeccionSoloLectura, RolCorrespondencia, RolContratacion, EtapaContratacion, ModuloAplicativo, Prisma } from "@/generated/prisma/client";
import { getSession, type SessionPayload } from "@/lib/auth";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { dependenciaYGrupos, dependenciasDelJefe } from "@/lib/gecon-alcance";
import { claveRolGecon } from "@/lib/flujos-roles-gecon";

export type PermisosUsuario = {
  esAdmin: boolean;
  tramites: Map<string, NivelAccesoTramite>;
  secciones: Set<SeccionSoloLectura>;
  correspondencia: RolCorrespondencia | null;
  dependenciaId: string | null;
  puedeFirmar: boolean;
  rolesContratacion: Set<RolContratacion>;
  contratistaId: string | null;
  supervisaExpedientes: Set<string>;
  asignadoExpedientes: Set<string>;
  expedientesTramite?: Set<string>;
  cargos: Set<string>;
  /** Nombres de los cargos (de entre `cargos`) que este usuario ejerce en encargo — se muestran con "(E)". */
  cargosEncargo: Set<string>;
  modulos: Set<ModuloAplicativo>;
  porPerfil: Set<string>;
  matriz: Map<string, Set<string>>;
  vigenciaVencida?: Set<string>;
  /** GECON: expedientes contractuales de los que esta persona es el contratista. */
  propiosExpedientes?: Set<string>;
  /**
   * GECON: matriz con la que actúa en su propio contrato (la del rol Contratista más sus excepciones).
   * Ahí no cuentan sus otros roles de GECON.
   */
  matrizComoContratista?: Map<string, Set<string>>;
  /** GECON: marca interna de los permisos reducidos con los que se evalúa su propio contrato. */
  actuaComoContratista?: boolean;
  /**
   * GECON, oferente invitado (23-dic-2026): solicitudes (expedienteId) en las que puede cargar sus propios documentos,
   * con el acceso vigente y la solicitud sin eliminar.
   */
  oferenteDeSolicitudes?: Set<string>;
  /** GECON, Unidad Gestora: su dependencia y sus grupos. */
  geconDependenciasUnidad?: Set<string>;
  /** GECON, Jefe de dependencia: su dependencia, sus grupos y las dependencias a su cargo. */
  geconDependenciasJefe?: Set<string>;
  /** GECON, roles por tarea: expedientes donde tiene o tuvo una tarea (firma, documento cargado o paso del flujo). */
  geconTareas?: Set<string>;
  /**
   * Módulos desactivados en /admin/modulos. Para el administrador siguen abiertos por URL (pruebas),
   * pero no salen en el menú, el Dashboard ni la campana de avisos.
   */
  ocultosEnMenu?: Set<ModuloMenu>;
};

export type ModuloMenu = ModuloAplicativo | "MEMORANDOS" | "INSTRUMENTOS";

/** El módulo se muestra en el menú, el Dashboard y los avisos (además del acceso propio de cada módulo). */
export function enMenu(permisos: PermisosUsuario, modulo: ModuloMenu): boolean {
  return !permisos.ocultosEnMenu?.has(modulo);
}

type UsuarioFresco = {
  activo: boolean;
  rol: "ADMIN" | "FUNCIONARIO";
  cargos: string[];
  cargosEncargo: string[];
  tramitesAcceso: { tramiteTipoId: string; nivel: NivelAccesoTramite }[];
  seccionesAcceso: { seccion: SeccionSoloLectura }[];
  rolCorrespondencia: RolCorrespondencia | null;
  rolCorrespondenciaVigenteHasta: Date | null;
  dependenciaId: string | null;
  accesoFirma: boolean;
  rolesContratacion: RolContratacion[];
  rolContratacionVigenteHasta: Date | null;
  modulosAcceso: ModuloAplicativo[];
  contratistaId: string | null;
  propiosExpedientes: string[];
  oferenteDeSolicitudes: string[];
  supervisaExpedientes: string[];
  asignadoExpedientes: string[];
  expedientesTramite: string[];
  terminosAceptadosEn: Date | null;
  permisosPerfil: { funcionalidad: string; acciones: string[] }[];
  /** Permisos del rol «GECON — Contratista» si lo tiene asignado (null si no lo tiene). */
  permisosPerfilContratista: { funcionalidad: string; acciones: string[] }[] | null;
  excepciones: { funcionalidad: string; tipo: "CONCEDER" | "QUITAR"; acciones: string[] }[];
} | null;

const obtenerUsuarioFresco = cache(async (userId: string): Promise<UsuarioFresco> => {
  const usuario = await db.usuario.findUnique({
    where: { id: userId },
    select: {
      activo: true,
      rol: true,
      cargoAsignaciones: { select: { encargo: true, cargo: { select: { nombre: true } } } },
      tramitesAcceso: { select: { tramiteTipoId: true, nivel: true } },
      seccionesAcceso: { select: { seccion: true } },
      rolCorrespondencia: true,
      rolCorrespondenciaVigenteHasta: true,
      dependenciaId: true,
      accesoFirma: true,
      rolesContratacion: true,
      rolContratacionVigenteHasta: true,
      modulosAcceso: true,
      contratista: { select: { id: true, expedientes: { select: { id: true } } } },
      solicitudesComoOferente: { where: { oferenteAccesoHasta: { gt: new Date() }, expediente: { eliminado: false } }, select: { expedienteId: true } },
      supervisionesContrato: { select: { expedienteId: true } },
      asignacionesContrato: { select: { expedienteId: true } },
      expedientesAsignacion: { select: { id: true } },
      visitasProgramadas: { where: { estado: { not: "CANCELADA" } }, select: { expedienteId: true } },
      participacionesVisita: { where: { visita: { estado: { not: "CANCELADA" } } }, select: { visita: { select: { expedienteId: true } } } },
      terminosAceptadosEn: true,
      perfiles: { select: { perfil: { select: { activo: true, claveOrigen: true, permisos: { select: { funcionalidad: true, acciones: true } } } } } },
      excepcionesPermiso: { select: { funcionalidad: true, tipo: true, acciones: true } },
    },
  });
  if (!usuario) return null;
  return {
    activo: usuario.activo,
    rol: usuario.rol,
    cargos: usuario.cargoAsignaciones.map((uc) => uc.cargo.nombre),
    cargosEncargo: usuario.cargoAsignaciones.filter((uc) => uc.encargo).map((uc) => uc.cargo.nombre),
    tramitesAcceso: usuario.tramitesAcceso,
    seccionesAcceso: usuario.seccionesAcceso,
    rolCorrespondencia: usuario.rolCorrespondencia,
    rolCorrespondenciaVigenteHasta: usuario.rolCorrespondenciaVigenteHasta,
    dependenciaId: usuario.dependenciaId,
    accesoFirma: usuario.accesoFirma,
    rolesContratacion: usuario.rolesContratacion,
    rolContratacionVigenteHasta: usuario.rolContratacionVigenteHasta,
    modulosAcceso: usuario.modulosAcceso,
    contratistaId: usuario.contratista?.id ?? null,
    propiosExpedientes: usuario.contratista?.expedientes.map((e) => e.id) ?? [],
    oferenteDeSolicitudes: usuario.solicitudesComoOferente.map((x) => x.expedienteId),
    supervisaExpedientes: usuario.supervisionesContrato.map((s) => s.expedienteId),
    asignadoExpedientes: usuario.asignacionesContrato.map((a) => a.expedienteId),
    expedientesTramite: [
      ...usuario.expedientesAsignacion.map((e) => e.id),
      ...usuario.visitasProgramadas.map((v) => v.expedienteId),
      ...usuario.participacionesVisita.map((p) => p.visita.expedienteId),
    ],
    terminosAceptadosEn: usuario.terminosAceptadosEn,
    permisosPerfil: usuario.perfiles.filter((up) => up.perfil.activo).flatMap((up) => up.perfil.permisos),
    permisosPerfilContratista: usuario.perfiles.some((up) => up.perfil.activo && up.perfil.claveOrigen === "GECON:CONTRATISTA")
      ? usuario.perfiles.filter((up) => up.perfil.activo && up.perfil.claveOrigen === "GECON:CONTRATISTA").flatMap((up) => up.perfil.permisos)
      : null,
    excepciones: usuario.excepcionesPermiso,
  };
});

/**
 * GECON: en su propio contrato, quien ya no tiene el rol Contratista (p. ej. pasó a planta)
 * solo lo consulta, sin la etapa precontractual.
 */
const MATRIZ_PROPIO_CONTRATO_SIN_ROL = [
  { funcionalidad: "gecon.acceso", acciones: ["LEER"] },
  { funcionalidad: "gecon.expedientes", acciones: ["LEER"] },
];

export function construirMatriz(
  permisosPerfil: { funcionalidad: string; acciones: string[] }[],
  excepciones: { funcionalidad: string; tipo: "CONCEDER" | "QUITAR"; acciones: string[] }[]
): Map<string, Set<string>> {
  const matriz = new Map<string, Set<string>>();
  const agregar = (f: string, a: string) => {
    if (!matriz.has(f)) matriz.set(f, new Set());
    matriz.get(f)!.add(a);
  };
  for (const p of permisosPerfil) for (const a of p.acciones) agregar(p.funcionalidad, a);
  for (const e of excepciones) if (e.tipo === "CONCEDER") for (const a of e.acciones) agregar(e.funcionalidad, a);
  for (const e of excepciones) if (e.tipo === "QUITAR") for (const a of e.acciones) matriz.get(e.funcionalidad)?.delete(a);
  return matriz;
}

export function rigePorPerfil(permisos: PermisosUsuario, modulo: string): boolean {
  return permisos.porPerfil.has(modulo);
}

export function tienePermiso(permisos: PermisosUsuario, funcionalidad: string, accion: string): boolean {
  return permisos.matriz.get(funcionalidad)?.has(accion) ?? false;
}

function sgdeaPorPerfil(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && rigePorPerfil(permisos, "SGDEA");
}

function sgdeaPermite(permisos: PermisosUsuario, funcionalidad: string, accion: string): boolean {
  return permisos.modulos.has("SGDEA") && !permisos.vigenciaVencida?.has("SGDEA") && tienePermiso(permisos, funcionalidad, accion);
}

export async function terminosAceptados(userId: string): Promise<boolean> {
  return Boolean((await obtenerUsuarioFresco(userId))?.terminosAceptadosEn);
}

export const obtenerModulosPorPerfil = cache(async (): Promise<string[]> => {
  const fila = await db.configuracionSitio.findUnique({ where: { id: "singleton" }, select: { modulosPorPerfil: true } });
  return fila?.modulosPorPerfil ?? [];
});

const SECCION_FUNCIONALIDAD: Record<SeccionSoloLectura, string> = {
  VITAL_BASE: "vital.solicitudes",
  VITAL_DASHBOARD: "vital.tablero",
  SINCA_BASE: "sinca.solicitudes",
  SINCA_DASHBOARD: "sinca.tablero",
  SINCA_MINERIA: "sinca.mineria",
};

export function derivarAlcances(entrada: {
  modulos: Set<ModuloAplicativo>;
  porPerfil: Set<string>;
  matriz: Map<string, Set<string>>;
  tramitesAcceso: { tramiteTipoId: string; nivel: NivelAccesoTramite }[];
  seccionesAcceso: { seccion: SeccionSoloLectura }[];
}): { tramites: Map<string, NivelAccesoTramite>; secciones: Set<SeccionSoloLectura> } {
  const { modulos, porPerfil, matriz } = entrada;
  const concede = (funcionalidad: string, accion: string) => matriz.get(funcionalidad)?.has(accion) ?? false;
  const tramites = new Map<string, NivelAccesoTramite>();
  const secciones = new Set<SeccionSoloLectura>();
  if (modulos.has("TRAMITES")) {
    if (porPerfil.has("TRAMITES")) {
      if (concede("tramites.expedientes", "LEER")) {
        const gestiona = concede("tramites.expedientes", "ACTUALIZAR");
        for (const t of entrada.tramitesAcceso) tramites.set(t.tramiteTipoId, t.nivel === "EDITAR" && gestiona ? "EDITAR" : "VER");
      }
    } else {
      for (const t of entrada.tramitesAcceso) tramites.set(t.tramiteTipoId, t.nivel);
    }
  }
  for (const seccion of Object.keys(SECCION_FUNCIONALIDAD) as SeccionSoloLectura[]) {
    const modulo = seccion.startsWith("VITAL_") ? "VITAL" : "SINCA";
    if (!modulos.has(modulo)) continue;
    const otorgada = porPerfil.has(modulo)
      ? concede(SECCION_FUNCIONALIDAD[seccion], "LEER")
      : entrada.seccionesAcceso.some((x) => x.seccion === seccion);
    if (otorgada) secciones.add(seccion);
  }
  return { tramites, secciones };
}

/** GECON: roles que ven por tarea (sus expedientes salen de lo que les toca hacer). Tesorería: los de cuentas aprobadas. */
export const ROLES_GECON_POR_TAREA: readonly RolContratacion[] = ["TALENTO_HUMANO", "BANCO_PROYECTOS", "PRESUPUESTO", "TESORERIA"];

const arbolDependenciasGecon = cache(async () => {
  const [arbol, aprobaciones] = await Promise.all([
    db.dependencia.findMany({ select: { id: true, parentId: true, nivel: true } }),
    db.dependenciaAprobacionContrato.findMany({ select: { dependenciaId: true, apruebaId: true } }),
  ]);
  return { arbol, aprobaciones };
});

/**
 * Expedientes contractuales donde la persona tiene o tuvo una tarea: firma pedida o hecha, documento cargado o paso del
 * flujo, incluido el paso en curso que está a cargo de uno de sus cargos o roles de GECON (`clavesCargo`, separadas por
 * saltos de línea para que la caché compare por valor).
 */
const expedientesConTareaGecon = cache(async (userId: string, clavesCargo: string): Promise<string[]> => {
  const claves = clavesCargo ? clavesCargo.split("\n") : [];
  const [solicitudes, firmas, cargados, instancias, pasos, pasosPorCargo, cuentasAprobadas] = await Promise.all([
    db.solicitudFirma.findMany({
      where: { usuarioAsignadoId: userId, documentoContratoId: { not: null } },
      select: { documentoContrato: { select: { expedienteId: true } } },
    }),
    db.firmaDocumentoContrato.findMany({ where: { usuarioId: userId }, select: { documento: { select: { expedienteId: true } } } }),
    db.documentoContrato.findMany({ where: { subidoPorId: userId }, select: { expedienteId: true }, distinct: ["expedienteId"] }),
    db.instanciaFlujo.findMany({ where: { asignadoAId: userId, expedienteContractualId: { not: null } }, select: { expedienteContractualId: true } }),
    db.pasoEjecutado.findMany({
      where: { responsableId: userId, instancia: { expedienteContractualId: { not: null } } },
      select: { instancia: { select: { expedienteContractualId: true } } },
    }),
    claves.length
      ? db.instanciaFlujo.findMany({
          where: { estado: "EN_CURSO", expedienteContractualId: { not: null }, pasoActual: { asignacion: "CARGO", cargoClave: { in: claves } } },
          select: { expedienteContractualId: true },
        })
      : Promise.resolve([] as { expedienteContractualId: string | null }[]),
    // Tesorería: su tarea es pagar, así que ve los contratos con algún mes del pago mensual aprobado (CD-CPS).
    claves.includes("GECON:TESORERIA")
      ? db.informeMensualContrato.findMany({ where: { estado: "APROBADO" }, select: { expedienteId: true }, distinct: ["expedienteId"] })
      : Promise.resolve([] as { expedienteId: string }[]),
  ]);
  const ids = [
    ...solicitudes.map((s) => s.documentoContrato?.expedienteId),
    ...firmas.map((f) => f.documento.expedienteId),
    ...cargados.map((d) => d.expedienteId),
    ...instancias.map((i) => i.expedienteContractualId),
    ...pasos.map((p) => p.instancia.expedienteContractualId),
    ...pasosPorCargo.map((i) => i.expedienteContractualId),
    ...cuentasAprobadas.map((c) => c.expedienteId),
  ];
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
});

export const obtenerPermisosUsuario = cache(async (userId: string): Promise<PermisosUsuario> => {
  const [usuario, config, modulosPorPerfil] = await Promise.all([obtenerUsuarioFresco(userId), getConfiguracionSitio(), obtenerModulosPorPerfil()]);
  const esAdmin = Boolean(usuario?.activo) && usuario?.rol === "ADMIN";
  const tramites = new Map<string, NivelAccesoTramite>();
  const secciones = new Set<SeccionSoloLectura>();
  const habilitados = new Set(usuario?.modulosAcceso ?? []);
  const visiblesGlobal: Record<ModuloAplicativo, boolean> = {
    TRAMITES: config.tramitesVisibleFuncionarios,
    SGDEA: config.sgdeaVisibleFuncionarios,
    GECON: config.geconVisibleFuncionarios,
    VITAL: config.vitalVisibleFuncionarios,
    SINCA: config.sincaVisibleFuncionarios,
    NEGOCIOS_VERDES: config.negociosVerdesVisibleFuncionarios !== false,
    RED_MONITOREO: config.redMonitoreoVisibleFuncionarios === true,
  };
  const modulos = new Set<ModuloAplicativo>(
    (Object.keys(visiblesGlobal) as ModuloAplicativo[]).filter((m) => esAdmin || (Boolean(usuario?.activo) && habilitados.has(m) && visiblesGlobal[m]))
  );
  const porPerfil = new Set(modulosPorPerfil);
  const matriz = usuario?.activo ? construirMatriz(usuario.permisosPerfil, usuario.excepciones) : new Map<string, Set<string>>();
  if (usuario?.activo && !esAdmin) {
    const alcances = derivarAlcances({ modulos, porPerfil, matriz, tramitesAcceso: usuario.tramitesAcceso, seccionesAcceso: usuario.seccionesAcceso });
    for (const [k, v] of alcances.tramites) tramites.set(k, v);
    for (const x of alcances.secciones) secciones.add(x);
  }
  const rolVencido = Boolean(usuario?.rolCorrespondenciaVigenteHasta && usuario.rolCorrespondenciaVigenteHasta < new Date());
  const sgdeaOculto = !modulos.has("SGDEA");
  const geconOculto = !modulos.has("GECON");
  const rolContratacionVencido = Boolean(
    usuario?.rolContratacionVigenteHasta && usuario.rolContratacionVigenteHasta < new Date()
  );
  // GECON: alcances por dependencia y por tarea, solo para quien los necesita (no pesan en los demás módulos).
  const geconActivo = Boolean(usuario?.activo) && !esAdmin && !geconOculto;
  const rolesGecon = new Set(geconActivo && !rolContratacionVencido ? usuario!.rolesContratacion : []);
  const concedeGecon = (f: string) => matriz.get(f)?.has("LEER") ?? false;
  const porPerfilGecon = porPerfil.has("GECON");
  const usaUnidad = geconActivo && (porPerfilGecon ? concedeGecon("gecon.unidadGestora") : rolesGecon.has("UNIDAD_GESTORA"));
  const usaJefe = geconActivo && (porPerfilGecon ? concedeGecon("gecon.dependencia") : rolesGecon.has("JEFE_DEPENDENCIA"));
  const usaTareas = geconActivo && (porPerfilGecon ? concedeGecon("gecon.tareas") : ROLES_GECON_POR_TAREA.some((r) => rolesGecon.has(r)));
  const dependenciaPropia = usuario?.activo ? usuario.dependenciaId : null;
  const arbolGecon = (usaUnidad || usaJefe) && dependenciaPropia ? await arbolDependenciasGecon() : null;
  const tareasGecon = usaTareas
    ? await expedientesConTareaGecon(userId, [...[...rolesGecon].map(claveRolGecon), ...(usuario?.cargos ?? [])].sort().join("\n"))
    : [];
  return {
    esAdmin,
    tramites,
    secciones,
    correspondencia: usuario?.activo && !rolVencido && !sgdeaOculto ? usuario.rolCorrespondencia : null,
    dependenciaId: usuario?.activo ? usuario.dependenciaId : null,
    puedeFirmar: esAdmin || Boolean(usuario?.activo && usuario.accesoFirma),
    rolesContratacion: new Set(usuario?.activo && !rolContratacionVencido && !geconOculto ? usuario.rolesContratacion : []),
    contratistaId: usuario?.activo && !geconOculto ? usuario.contratistaId : null,
    propiosExpedientes: new Set(usuario?.activo && !geconOculto ? usuario.propiosExpedientes : []),
    oferenteDeSolicitudes: new Set(usuario?.activo && !geconOculto ? usuario.oferenteDeSolicitudes : []),
    matrizComoContratista:
      usuario?.activo && !geconOculto && usuario.contratistaId
        ? construirMatriz(usuario.permisosPerfilContratista ?? MATRIZ_PROPIO_CONTRATO_SIN_ROL, usuario.excepciones)
        : undefined,
    geconDependenciasUnidad: usaUnidad && arbolGecon && dependenciaPropia ? dependenciaYGrupos(arbolGecon.arbol, dependenciaPropia) : undefined,
    geconDependenciasJefe:
      usaJefe && arbolGecon && dependenciaPropia ? dependenciasDelJefe(arbolGecon.arbol, arbolGecon.aprobaciones, dependenciaPropia) : undefined,
    geconTareas: usaTareas ? new Set(tareasGecon) : undefined,
    supervisaExpedientes: new Set(usuario?.activo && !geconOculto ? usuario.supervisaExpedientes : []),
    asignadoExpedientes: new Set(usuario?.activo && !geconOculto ? usuario.asignadoExpedientes : []),
    expedientesTramite: new Set(usuario?.activo && modulos.has("TRAMITES") ? usuario.expedientesTramite : []),
    cargos: new Set(usuario?.activo ? usuario.cargos : []),
    cargosEncargo: new Set(usuario?.activo ? usuario.cargosEncargo : []),
    modulos,
    porPerfil,
    matriz,
    vigenciaVencida: new Set([...(rolVencido ? ["SGDEA"] : []), ...(rolContratacionVencido ? ["GECON"] : [])]),
    ocultosEnMenu: new Set<ModuloMenu>([
      ...(Object.keys(visiblesGlobal) as ModuloAplicativo[]).filter((m) => !visiblesGlobal[m]),
      ...(config.memorandosVisibleFuncionarios === false ? (["MEMORANDOS"] as const) : []),
      ...(config.instrumentosVisibleFuncionarios === false ? (["INSTRUMENTOS"] as const) : []),
    ]),
  };
});

export const verificarSesion = cache(async (): Promise<SessionPayload | null> => {
  const session = await getSession();
  if (!session) return null;
  const usuario = await obtenerUsuarioFresco(session.userId);
  if (!usuario || !usuario.activo) return null;
  return {
    userId: session.userId,
    email: session.email,
    nombre: session.nombre,
    rol: usuario.rol,
    cargos: usuario.cargos,
    cargosEncargo: usuario.cargosEncargo,
  };
});

export function puedeAccederTramite(permisos: PermisosUsuario, tramiteTipoId: string): boolean {
  return permisos.esAdmin || permisos.tramites.has(tramiteTipoId);
}

export function puedeVerExpedienteTramite(permisos: PermisosUsuario, expediente: { id: string; tramiteTipoId: string }): boolean {
  return puedeAccederTramite(permisos, expediente.tramiteTipoId) || Boolean(permisos.expedientesTramite?.has(expediente.id));
}

export function puedeEditarTramite(permisos: PermisosUsuario, tramiteTipoId: string): boolean {
  return permisos.esAdmin || permisos.tramites.get(tramiteTipoId) === "EDITAR";
}

export function puedeAccederSeccion(permisos: PermisosUsuario, seccion: SeccionSoloLectura): boolean {
  return permisos.esAdmin || permisos.secciones.has(seccion);
}

function tramitesPorPerfil(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && rigePorPerfil(permisos, "TRAMITES");
}

function tramitesPermite(permisos: PermisosUsuario, funcionalidad: string, accion: string): boolean {
  return permisos.modulos.has("TRAMITES") && tienePermiso(permisos, funcionalidad, accion);
}

export function puedeAccederSolicitantes(permisos: PermisosUsuario): boolean {
  if (tramitesPorPerfil(permisos)) return tramitesPermite(permisos, "tramites.solicitantes", "LEER") && permisos.tramites.size > 0;
  return permisos.esAdmin || permisos.tramites.size > 0;
}

export async function puedeEditarExpediente(userId: string, expedienteId: string): Promise<boolean> {
  const permisos = await obtenerPermisosUsuario(userId);
  if (permisos.esAdmin) return true;
  const expediente = await db.expediente.findUnique({ where: { id: expedienteId }, select: { tramiteTipoId: true } });
  if (!expediente) return true;
  return puedeEditarTramite(permisos, expediente.tramiteTipoId);
}

export function puedeAccederCorrespondencia(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.bandeja", "LEER");
  return permisos.esAdmin || permisos.correspondencia !== null;
}

export function puedeRadicar(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.radicacion", "CREAR");
  return permisos.esAdmin || permisos.correspondencia === "OPERADOR_VENTANILLA" || permisos.correspondencia === "ADMIN_ARCHIVO";
}

export function puedeDespachar(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.radicacion", "ACTUALIZAR");
  return puedeRadicar(permisos);
}

export function puedeFirmar(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return permisos.puedeFirmar && sgdeaPermite(permisos, "sgdea.firma", "ACTUALIZAR");
  return puedeAccederCorrespondencia(permisos) && permisos.puedeFirmar;
}

export function puedeDistribuir(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.reparto", "ACTUALIZAR");
  return (
    permisos.esAdmin ||
    permisos.correspondencia === "OPERADOR_VENTANILLA" ||
    permisos.correspondencia === "ADMIN_ARCHIVO"
  );
}

export function esJefeDeReparto(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.reparto-interno", "ACTUALIZAR");
  return permisos.correspondencia === "JEFE_DEPENDENCIA";
}

export function puedeGestionarArchivo(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.archivo", "ACTUALIZAR");
  return puedeAdministrarArchivo(permisos);
}

export function puedeEnviarMemorandoPorPerfil(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.memorandos", "CREAR");
  return puedeRadicar(permisos);
}

export function puedeDevolverReparto(
  permisos: PermisosUsuario,
  usuarioId: string,
  distribucionesVigentes: { usuarioId: string | null; dependenciaId: string | null }[]
): boolean {
  if (puedeDistribuir(permisos)) return false;
  return distribucionesVigentes.some((d) =>
    d.usuarioId
      ? d.usuarioId === usuarioId
      : Boolean(d.dependenciaId) && d.dependenciaId === permisos.dependenciaId
  );
}

export function puedeSubdistribuirInternamente(
  permisos: PermisosUsuario,
  usuarioId: string,
  comunicacion: { dependenciaDestinoId: string | null },
  distribucionesVigentes: { usuarioId: string | null; dependenciaId: string | null }[]
): boolean {
  if (!esJefeDeReparto(permisos)) return false;
  if (!permisos.dependenciaId || comunicacion.dependenciaDestinoId !== permisos.dependenciaId) return false;
  return distribucionesVigentes.some(
    (d) => d.usuarioId === usuarioId || (!d.usuarioId && d.dependenciaId === permisos.dependenciaId)
  );
}

export function puedeAdministrarArchivo(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return sgdeaPermite(permisos, "sgdea.configuracion", "ACTUALIZAR");
  return permisos.esAdmin || permisos.correspondencia === "ADMIN_ARCHIVO";
}

export function puedeResponderComoAsignado(
  permisos: PermisosUsuario,
  usuarioId: string,
  distribucionesVigentes: { usuarioId: string | null; dependenciaId: string | null }[]
): boolean {
  if (!puedeAccederCorrespondencia(permisos)) return false;
  if (permisos.esAdmin) return true;
  if (sgdeaPorPerfil(permisos) && !sgdeaPermite(permisos, "sgdea.respuesta", "CREAR")) return false;
  return distribucionesVigentes.some((d) =>
    d.usuarioId
      ? d.usuarioId === usuarioId
      : Boolean(d.dependenciaId) && d.dependenciaId === permisos.dependenciaId
  );
}

export function puedeGestionarExpedienteDeDependencia(permisos: PermisosUsuario, dependenciaId: string): boolean {
  if (!puedeAccederCorrespondencia(permisos)) return false;
  if (sgdeaPorPerfil(permisos) && !sgdeaPermite(permisos, "sgdea.expedientes", "ACTUALIZAR")) return false;
  if (permisos.esAdmin || puedeGestionarArchivo(permisos)) return true;
  return permisos.dependenciaId === dependenciaId;
}

export function puedeVerNivelAccesoExpediente(
  permisos: PermisosUsuario,
  expediente: { nivelAcceso: string; dependenciaId: string }
): boolean {
  if (expediente.nivelAcceso === "PUBLICA") return puedeAccederCorrespondencia(permisos);
  if (sgdeaPorPerfil(permisos)) {
    if (!puedeAccederCorrespondencia(permisos) || !sgdeaPermite(permisos, "sgdea.expedientes", "LEER")) return false;
    return puedeGestionarArchivo(permisos) || permisos.dependenciaId === expediente.dependenciaId;
  }
  return puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId);
}

export function puedeCerrarExpediente(permisos: PermisosUsuario): boolean {
  return puedeGestionarArchivo(permisos);
}

export function tieneRolContratacion(permisos: PermisosUsuario, rol: RolContratacion): boolean {
  return permisos.rolesContratacion.has(rol);
}

function geconPorPerfil(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && rigePorPerfil(permisos, "GECON");
}

function geconPermite(permisos: PermisosUsuario, funcionalidad: string, accion: string): boolean {
  return permisos.modulos.has("GECON") && !permisos.vigenciaVencida?.has("GECON") && tienePermiso(permisos, funcionalidad, accion);
}

/** GECON: si la matriz deja cargar documentos («gecon.documentos», crear). Sin matriz deciden los roles. */
export function geconPuedeCargarDocumentos(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.documentos", "CREAR");
  return true;
}

export function veTodosLosContratos(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.todos", "LEER");
  return permisos.esAdmin || tieneRolContratacion(permisos, "ADMINISTRADOR_CONTRATACION") || tieneRolContratacion(permisos, "JEFE_CONTRATACION");
}

/** Jefe de dependencia: ve los contratos de su dependencia, sus grupos y las dependencias a su cargo. */
export function veContratosDeSuDependencia(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.dependencia", "LEER");
  return tieneRolContratacion(permisos, "JEFE_DEPENDENCIA");
}

/** Unidad Gestora: ve los contratos de su dependencia y sus grupos. */
export function veContratosDeSuUnidad(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.unidadGestora", "LEER");
  return tieneRolContratacion(permisos, "UNIDAD_GESTORA");
}

/** Tesorería: la bandeja «Cuentas por pagar». También la ven quienes ven todos los contratos. */
export function veCuentasPorPagar(permisos: PermisosUsuario): boolean {
  if (permisos.esAdmin || veTodosLosContratos(permisos)) return true;
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.tesoreria", "LEER");
  return tieneRolContratacion(permisos, "TESORERIA");
}

/**
 * Tesorería marca pagada a mano la cuenta de un mes cuando el contrato no está enlazado con SECOP II y GECON no puede ver
 * el pago (decisión del usuario del 11-dic-2026). Solo quien tiene el rol Tesorería.
 */
export function puedeMarcarCuentaPagada(permisos: PermisosUsuario): boolean {
  return tieneRolContratacion(permisos, "TESORERIA") && veCuentasPorPagar(permisos);
}

/** Roles por tarea (Talento Humano, Banco de Programas y Proyectos, Presupuesto): ven donde tienen o tuvieron una tarea. */
export function veContratosPorTarea(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.tareas", "LEER");
  return ROLES_GECON_POR_TAREA.some((r) => tieneRolContratacion(permisos, r));
}

const propiaDependencia = (permisos: PermisosUsuario) => new Set(permisos.dependenciaId ? [permisos.dependenciaId] : []);

/** Dependencias cuyos contratos ve como Jefe de dependencia. */
export function dependenciasDeJefe(permisos: PermisosUsuario): Set<string> {
  return permisos.geconDependenciasJefe ?? propiaDependencia(permisos);
}

/** Dependencias cuyos contratos ve como Unidad Gestora. */
export function dependenciasDeUnidad(permisos: PermisosUsuario): Set<string> {
  return permisos.geconDependenciasUnidad ?? propiaDependencia(permisos);
}

function esDeSuUnidad(permisos: PermisosUsuario, dependenciaId: string): boolean {
  return veContratosDeSuUnidad(permisos) && dependenciasDeUnidad(permisos).has(dependenciaId);
}

function tieneTareaEn(permisos: PermisosUsuario, expedienteId: string): boolean {
  return veContratosPorTarea(permisos) && Boolean(permisos.geconTareas?.has(expedienteId));
}

export function esPersonalContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.expedientes", "CREAR") && !veTodosLosContratos(permisos);
  return tieneRolContratacion(permisos, "FUNCIONARIO_CONTRATACION");
}

export function supervisaElExpediente(permisos: PermisosUsuario, expedienteId: string): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.acceso", "LEER") && permisos.supervisaExpedientes.has(expedienteId);
  return tieneRolContratacion(permisos, "SUPERVISOR_INTERVENTOR") && permisos.supervisaExpedientes.has(expedienteId);
}

/** Su acceso a GECON es solo el de contratista (sin otros roles que den la etapa precontractual). */
export function esContratistaGecon(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.acceso", "LEER") && !geconPermite(permisos, "gecon.precontractual", "LEER");
  return !permisos.esAdmin && permisos.rolesContratacion.has("CONTRATISTA") && [...permisos.rolesContratacion].every((r) => r === "CONTRATISTA");
}

/** Tiene el rol Contratista de GECON, solo o junto con otros roles. */
export function tieneRolContratistaGecon(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && permisos.rolesContratacion.has("CONTRATISTA");
}

export const MENSAJE_PROPIO_CONTRATO = "En su propio contrato solo puede actuar como contratista.";

/**
 * El expediente es de un contrato suyo (es el contratista). Ahí actúa solo como contratista aunque tenga otros
 * roles de GECON: no gestiona, no valida, no asigna firmantes y la etapa precontractual sigue la regla del contratista.
 */
export function esSuPropioContrato(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  if (permisos.esAdmin || permisos.actuaComoContratista || !permisos.contratistaId) return false;
  if (permisos.propiosExpedientes?.has(expediente.id)) return true;
  return expediente.contratistaId != null && expediente.contratistaId === permisos.contratistaId;
}

/** Permisos con los que se evalúa su propio contrato: solo los del rol Contratista (más sus excepciones). */
function comoContratista(permisos: PermisosUsuario): PermisosUsuario {
  // En su propio contrato nada amplía el alcance (ver todos o los de su dependencia), ni siquiera una excepción.
  const matriz = new Map(permisos.matrizComoContratista ?? permisos.matriz);
  matriz.delete("gecon.todos");
  matriz.delete("gecon.dependencia");
  return {
    ...permisos,
    actuaComoContratista: true,
    matriz,
    rolesContratacion: new Set<RolContratacion>(permisos.rolesContratacion.has("CONTRATISTA") ? ["CONTRATISTA"] : []),
    asignadoExpedientes: new Set(),
    supervisaExpedientes: new Set(),
    dependenciaId: null,
    geconDependenciasUnidad: new Set(),
    geconDependenciasJefe: new Set(),
    geconTareas: new Set(),
  };
}

function enSuContrato(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): PermisosUsuario {
  return esSuPropioContrato(permisos, expediente) ? comoContratista(permisos) : permisos;
}

/** Permisos con los que actúa en este expediente: en su propio contrato, solo los de contratista. */
export function permisosEnExpediente(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): PermisosUsuario {
  return enSuContrato(permisos, expediente);
}

/** En este expediente ve como contratista: sin la etapa precontractual ni las pestañas de gestión. */
export function veComoContratista(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  return esContratistaGecon(enSuContrato(permisos, expediente));
}

/** Cómo ve sus propios contratos: si los ve y si ve su etapa precontractual. */
export function vistaDeSuPropioContrato(permisos: PermisosUsuario): { ve: boolean; precontractual: boolean } {
  if (permisos.esAdmin || !permisos.contratistaId) return { ve: false, precontractual: false };
  const p = comoContratista(permisos);
  if (geconPorPerfil(p)) {
    return {
      ve: geconPermite(p, "gecon.acceso", "LEER") && geconPermite(p, "gecon.expedientes", "LEER"),
      precontractual: geconPermite(p, "gecon.precontractual", "LEER"),
    };
  }
  return { ve: tieneRolContratacion(p, "CONTRATISTA"), precontractual: false };
}

/** Filtro de expedientes que no son contratos suyos (null si no es contratista o es administrador). */
export function whereNoEsSuContrato(permisos: PermisosUsuario): Prisma.ExpedienteContractualWhereInput | null {
  if (permisos.esAdmin || !permisos.contratistaId) return null;
  return { OR: [{ contratistaId: null }, { contratistaId: { not: permisos.contratistaId } }] };
}

/** Documentos de contrato que puede ver en listados y conteos: sin la etapa precontractual de lo que ve como contratista. */
export function filtroDocumentosVisiblesContrato(permisos: PermisosUsuario): Prisma.DocumentoContratoWhereInput | undefined {
  if (permisos.esAdmin) return undefined;
  if (esContratistaGecon(permisos)) return { etapa: { not: "PRECONTRACTUAL" } };
  const noEsSuyo = whereNoEsSuContrato(permisos);
  if (!noEsSuyo || vistaDeSuPropioContrato(permisos).precontractual) return undefined;
  return { OR: [{ etapa: { not: "PRECONTRACTUAL" } }, { expediente: noEsSuyo }] };
}

export function puedeAccederContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.acceso", "LEER");
  return permisos.esAdmin || permisos.rolesContratacion.size > 0;
}

export function puedeAdministrarContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.disposicion", "ACTUALIZAR");
  return permisos.esAdmin || tieneRolContratacion(permisos, "ADMINISTRADOR_CONTRATACION");
}

export function puedeAprobarEtapaContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.etapas", "ACTUALIZAR");
  return permisos.esAdmin || tieneRolContratacion(permisos, "JEFE_CONTRATACION") || tieneRolContratacion(permisos, "ADMINISTRADOR_CONTRATACION");
}

export function puedeAdministrarCatalogoContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.catalogo", "ACTUALIZAR");
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeCrearExpedienteContractual(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.expedientes", "CREAR");
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos) || tieneRolContratacion(permisos, "FUNCIONARIO_CONTRATACION");
}

export function puedeVerTableroContratos(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.tablero", "LEER");
  return (
    puedeAdministrarContratacion(permisos) ||
    puedeAprobarEtapaContratacion(permisos) ||
    (["FUNCIONARIO_CONTRATACION", "JEFE_DEPENDENCIA", "SUPERVISOR_INTERVENTOR"] as const).some((r) => tieneRolContratacion(permisos, r))
  );
}

function gestionaComoPersonal(permisos: PermisosUsuario, expedienteId: string): boolean {
  if (geconPorPerfil(permisos)) return permisos.asignadoExpedientes.has(expedienteId);
  return tieneRolContratacion(permisos, "FUNCIONARIO_CONTRATACION") && permisos.asignadoExpedientes.has(expedienteId);
}

/**
 * Actúa en el expediente como Oficina de Contratación: ve todos los contratos (Servidor designado, Jefe o Administrador
 * de contratación) o es el Profesional líder asignado. Quien solo consulta (Dirección General, Control Interno) no carga
 * nada: eso lo decide antes «gecon.documentos».
 */
export function actuaComoContratacion(permisos: PermisosUsuario, expedienteId: string): boolean {
  return (veTodosLosContratos(permisos) && !esSoloServidorDesignado(permisos)) || gestionaComoPersonal(permisos, expedienteId);
}

/**
 * Servidor designado (el radicador) sin otro papel de Contratación: aunque ve todos los contratos, en el expediente no
 * actúa como la Oficina de Contratación. Su parte es la del A-BS-PR29: el paso 8 de la solicitud (act. 5), el número y
 * la fecha del contrato (act. 19), el memorando y el registro presupuestal (act. 23 y 24) y el acta de aprobación de
 * garantías (act. 26). No valida los documentos del expediente: eso es del Profesional líder (22-dic-2026).
 */
export function esSoloServidorDesignado(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && tieneRolContratacion(permisos, "SERVIDOR_DESIGNADO") && !puedeEliminarExpedienteContractual(permisos);
}

function gestionaComoSupervisor(permisos: PermisosUsuario, expedienteId: string): boolean {
  if (geconPorPerfil(permisos)) return permisos.supervisaExpedientes.has(expedienteId);
  return tieneRolContratacion(permisos, "SUPERVISOR_INTERVENTOR") && permisos.supervisaExpedientes.has(expedienteId);
}

function esJefeDeLaDependencia(permisos: PermisosUsuario, dependenciaId: string): boolean {
  return veContratosDeSuDependencia(permisos) && dependenciasDeJefe(permisos).has(dependenciaId);
}

function esContratistaDelExpediente(permisos: PermisosUsuario, expediente: { id?: string; contratistaId: string | null }): boolean {
  const propio =
    permisos.contratistaId !== null &&
    (permisos.contratistaId === expediente.contratistaId || Boolean(expediente.id && permisos.propiosExpedientes?.has(expediente.id)));
  if (geconPorPerfil(permisos)) return propio;
  return tieneRolContratacion(permisos, "CONTRATISTA") && propio;
}

type ExpedienteAlcance = { id: string; contratistaId: string | null; dependenciaSolicitanteId: string };

/**
 * Ve el expediente solo porque tiene una tarea en él (Talento Humano, Banco de Proyectos, Presupuesto, Tesorería), sin
 * otro papel que se lo muestre: le toca la vista reducida, con los datos básicos, su paso y solo los documentos de su
 * parte (decisión del usuario, 26-dic-2026). Contratación, el administrador, Consulta, la Unidad Gestora, el jefe de la
 * dependencia, el supervisor y el contratista siguen viendo el expediente como antes.
 */
export function veExpedienteSoloPorTarea(permisos: PermisosUsuario, expediente: ExpedienteAlcance): boolean {
  permisos = enSuContrato(permisos, expediente);
  if (permisos.esAdmin || veTodosLosContratos(permisos) || !tieneTareaEn(permisos, expediente.id)) return false;
  return !(
    gestionaComoPersonal(permisos, expediente.id) ||
    gestionaComoSupervisor(permisos, expediente.id) ||
    esContratistaDelExpediente(permisos, expediente) ||
    esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId) ||
    esDeSuUnidad(permisos, expediente.dependenciaSolicitanteId)
  );
}

export type DocumentoDeLaParte = { etapa?: EtapaContratacion; subidoPorId: string; requisito: RequisitoOrdenableFo80 | null };

/**
 * Para quien ve el expediente solo por tarea: en Precontractual, solo lo que cargó y los documentos de su parte del
 * A-BS-FO80 (gecon-vista-por-tarea.ts). Las firmas que le pidieron las sigue viendo por su solicitud de firma. Las demás
 * etapas y las demás personas no cambian.
 */
export function esDocumentoDeSuParte(permisos: PermisosUsuario, expediente: ExpedienteAlcance, documento: DocumentoDeLaParte, usuarioId: string): boolean {
  if (documento.etapa && documento.etapa !== "PRECONTRACTUAL") return true;
  if (!veExpedienteSoloPorTarea(permisos, expediente)) return true;
  return documento.subidoPorId === usuarioId || esFo80DeSusRoles(rolesPorTareaDe(permisos), documento.requisito);
}

/** Los roles por tarea que tiene la persona (para saber qué documentos son de su parte). */
export function rolesPorTareaDe(permisos: PermisosUsuario): RolContratacion[] {
  return ROLES_GECON_POR_TAREA.filter((r) => tieneRolContratacion(permisos, r));
}

function enAlcance(permisos: PermisosUsuario, expediente: ExpedienteAlcance, etapa?: EtapaContratacion): boolean {
  if (veTodosLosContratos(permisos)) return true;
  const relacionado =
    gestionaComoPersonal(permisos, expediente.id) ||
    gestionaComoSupervisor(permisos, expediente.id) ||
    esContratistaDelExpediente(permisos, expediente) ||
    esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId) ||
    esDeSuUnidad(permisos, expediente.dependenciaSolicitanteId) ||
    tieneTareaEn(permisos, expediente.id);
  if (!relacionado) return false;
  return etapa !== "PRECONTRACTUAL" || geconPermite(permisos, "gecon.precontractual", "LEER");
}

export function puedeEditarSinTrazaDocumentoContrato(permisos: PermisosUsuario, expediente?: { id: string; contratistaId?: string | null }): boolean {
  if (expediente && esSuPropioContrato(permisos, expediente)) return false;
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.documentos", "ACTUALIZAR") && veTodosLosContratos(permisos);
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeSubirDocumentoContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; contratistaId: string | null; dependenciaSolicitanteId?: string },
  etapa: EtapaContratacion
): boolean {
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    return geconPermite(permisos, "gecon.documentos", "CREAR") && enAlcance(permisos, { dependenciaSolicitanteId: "", ...expediente }, etapa);
  }
  if (puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos)) return true;
  if (gestionaComoPersonal(permisos, expediente.id) || gestionaComoSupervisor(permisos, expediente.id)) return true;
  return etapa !== "PRECONTRACTUAL" && esContratistaDelExpediente(permisos, expediente);
}

export function puedeAdministrarGecon(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.administracion", "ACTUALIZAR");
  return permisos.esAdmin || puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeGestionarPeriodosInforme(permisos: PermisosUsuario, expediente: { id: string; contratistaId: string | null }): boolean {
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    return geconPermite(permisos, "gecon.informes", "ACTUALIZAR") && enAlcance(permisos, { dependenciaSolicitanteId: "", ...expediente }, "CONTRACTUAL");
  }
  return !esContratistaGecon(permisos) && puedeSubirDocumentoContrato(permisos, expediente, "CONTRACTUAL");
}

export function puedeRegistrarModificacionContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; contratistaId: string | null; cerrado: boolean }
): boolean {
  return !expediente.cerrado && puedeGestionarPeriodosInforme(permisos, expediente);
}

export function puedeAsignarFirmantesDocumentoContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; dependenciaSolicitanteId: string; contratistaId?: string | null }
): boolean {
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    if (!geconPermite(permisos, "gecon.firmantes", "ACTUALIZAR")) return false;
    return (
      veTodosLosContratos(permisos) ||
      gestionaComoPersonal(permisos, expediente.id) ||
      esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId) ||
      esDeSuUnidad(permisos, expediente.dependenciaSolicitanteId) ||
      gestionaComoSupervisor(permisos, expediente.id)
    );
  }
  if (puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos)) return true;
  return (
    gestionaComoPersonal(permisos, expediente.id) ||
    esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId) ||
    esDeSuUnidad(permisos, expediente.dependenciaSolicitanteId) ||
    gestionaComoSupervisor(permisos, expediente.id)
  );
}

export function puedeEditarConTrazaDocumentoContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; contratistaId?: string | null },
  documentoEtapa: EtapaContratacion
): boolean {
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    if (!geconPermite(permisos, "gecon.documentos", "ACTUALIZAR") || veTodosLosContratos(permisos)) return false;
    if (gestionaComoPersonal(permisos, expediente.id)) return true;
    return documentoEtapa !== "PRECONTRACTUAL" && gestionaComoSupervisor(permisos, expediente.id);
  }
  if (gestionaComoPersonal(permisos, expediente.id)) return true;
  if (documentoEtapa === "PRECONTRACTUAL") return false;
  return gestionaComoSupervisor(permisos, expediente.id);
}

export function puedeValidarDocumentoContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; dependenciaSolicitanteId: string; contratistaId?: string | null },
  documentoEtapa: EtapaContratacion
): boolean {
  if (documentoEtapa !== "PRECONTRACTUAL") return false;
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    if (!geconPermite(permisos, "gecon.validacion", "ACTUALIZAR")) return false;
    return (
      (veTodosLosContratos(permisos) && !esSoloServidorDesignado(permisos)) ||
      gestionaComoPersonal(permisos, expediente.id) ||
      esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId)
    );
  }
  if (puedeEditarSinTrazaDocumentoContrato(permisos, expediente)) return true;
  return gestionaComoPersonal(permisos, expediente.id) || esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId);
}

export function puedeVerRegistroContratistas(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.contratistas", "LEER");
  return (
    permisos.esAdmin ||
    (["ADMINISTRADOR_CONTRATACION", "JEFE_CONTRATACION", "FUNCIONARIO_CONTRATACION", "SUPERVISOR_INTERVENTOR"] as const).some((r) =>
      tieneRolContratacion(permisos, r)
    )
  );
}

export function puedeGestionarContratistas(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.contratistas", "ACTUALIZAR");
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeRegistrarContratistaMinimo(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.contratistas", "CREAR");
  return puedeGestionarContratistas(permisos) || tieneRolContratacion(permisos, "FUNCIONARIO_CONTRATACION");
}

export function puedeAsignarPersonalContrato(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.personal", "ACTUALIZAR");
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeSubirEnCualquierEtapaContrato(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) {
    return geconPermite(permisos, "gecon.documentos", "CREAR") && (veTodosLosContratos(permisos) || geconPermite(permisos, "gecon.expedientes", "CREAR"));
  }
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos) || tieneRolContratacion(permisos, "FUNCIONARIO_CONTRATACION");
}

export function puedeGestionarExpedienteCompleto(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  if (esSuPropioContrato(permisos, expediente)) return false;
  if (geconPorPerfil(permisos)) {
    if (!geconPermite(permisos, "gecon.documentos", "ACTUALIZAR")) return false;
    return veTodosLosContratos(permisos) || gestionaComoPersonal(permisos, expediente.id) || gestionaComoSupervisor(permisos, expediente.id);
  }
  if (puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos)) return true;
  return gestionaComoPersonal(permisos, expediente.id) || gestionaComoSupervisor(permisos, expediente.id);
}

export function puedeEditarDatosContrato(permisos: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  if (esSuPropioContrato(permisos, expediente)) return false;
  if (geconPorPerfil(permisos)) {
    return geconPermite(permisos, "gecon.expedientes", "ACTUALIZAR") && (veTodosLosContratos(permisos) || gestionaComoPersonal(permisos, expediente.id));
  }
  if (puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos)) return true;
  return gestionaComoPersonal(permisos, expediente.id);
}

export function puedeGestionarEtapasContratacion(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.etapas", "ACTUALIZAR");
  return puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos);
}

export function puedeEliminarExpedienteContractual(permisos: PermisosUsuario): boolean {
  if (geconPorPerfil(permisos)) return geconPermite(permisos, "gecon.expedientes", "ELIMINAR");
  return permisos.esAdmin || puedeAprobarEtapaContratacion(permisos);
}

export function puedeVerExpedienteContractual(
  permisos: PermisosUsuario,
  expediente: { id: string; contratistaId: string | null; dependenciaSolicitanteId: string; etapaActual: EtapaContratacion; eliminado: boolean }
): boolean {
  if (expediente.eliminado) return false;
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    return geconPermite(permisos, "gecon.expedientes", "LEER") && enAlcance(permisos, expediente, expediente.etapaActual);
  }
  if (puedeAdministrarContratacion(permisos) || puedeAprobarEtapaContratacion(permisos)) return true;
  if (
    gestionaComoPersonal(permisos, expediente.id) ||
    esJefeDeLaDependencia(permisos, expediente.dependenciaSolicitanteId) ||
    esDeSuUnidad(permisos, expediente.dependenciaSolicitanteId) ||
    tieneTareaEn(permisos, expediente.id) ||
    gestionaComoSupervisor(permisos, expediente.id)
  ) {
    return true;
  }
  return expediente.etapaActual !== "PRECONTRACTUAL" && esContratistaDelExpediente(permisos, expediente);
}

export function puedeVerDocumentoContrato(
  permisos: PermisosUsuario,
  expediente: { id: string; contratistaId: string | null; dependenciaSolicitanteId: string; etapaActual: EtapaContratacion; eliminado: boolean },
  documentoEtapa: EtapaContratacion,
  /** El documento y quién pregunta: con ellos, quien ve solo por tarea ve solo lo de su parte en Precontractual. */
  documento?: DocumentoDeLaParte & { usuarioId: string }
): boolean {
  if (documento && !esDocumentoDeSuParte(permisos, expediente, { ...documento, etapa: documentoEtapa }, documento.usuarioId)) return false;
  permisos = enSuContrato(permisos, expediente);
  if (geconPorPerfil(permisos)) {
    if (documentoEtapa === "PRECONTRACTUAL" && !geconPermite(permisos, "gecon.precontractual", "LEER")) return false;
    return puedeVerExpedienteContractual(permisos, expediente);
  }
  if (esContratistaGecon(permisos) && documentoEtapa === "PRECONTRACTUAL") return false;
  return puedeVerExpedienteContractual(permisos, expediente);
}

export async function tieneSolicitudFirmaEnExpedienteContractual(usuarioId: string, expedienteId: string): Promise<boolean> {
  const n = await db.solicitudFirma.count({ where: { usuarioAsignadoId: usuarioId, documentoContrato: { expedienteId } } });
  return n > 0;
}

export async function tieneFirmaOSolicitudEnDocumentoContrato(usuarioId: string, documentoId: string): Promise<boolean> {
  const [firmas, solicitudes] = await Promise.all([
    db.firmaDocumentoContrato.count({ where: { usuarioId, documentoId } }),
    db.solicitudFirma.count({ where: { usuarioAsignadoId: usuarioId, documentoContratoId: documentoId } }),
  ]);
  return firmas + solicitudes > 0;
}

function esVentanilla(permisos: PermisosUsuario): boolean {
  if (sgdeaPorPerfil(permisos)) return puedeRadicar(permisos) && !puedeAdministrarArchivo(permisos);
  return permisos.correspondencia === "OPERADOR_VENTANILLA";
}

function actuaComoRadicador(permisos: PermisosUsuario, comunicacion: { radicadoPorId: string | null }, usuarioId: string): boolean {
  if (permisos.esAdmin) return false;
  return esVentanilla(permisos) || comunicacion.radicadoPorId === usuarioId;
}

export function puedeAsignarFirmantesComunicacion(
  permisos: PermisosUsuario,
  comunicacion: { radicadoPorId: string | null },
  usuarioId: string,
): boolean {
  if (!puedeAccederCorrespondencia(permisos)) return false;
  if (permisos.esAdmin) return true;
  // Un contratista no asigna firmas en el SGDEA, aunque en GECON tenga además otros roles.
  if (esContratistaGecon(permisos) || tieneRolContratistaGecon(permisos)) return false;
  return !actuaComoRadicador(permisos, comunicacion, usuarioId);
}

export function puedeFirmarComunicacionDirecto(
  permisos: PermisosUsuario,
  comunicacion: { radicadoPorId: string | null },
  usuarioId: string,
): boolean {
  return puedeFirmar(permisos) && !actuaComoRadicador(permisos, comunicacion, usuarioId);
}

const CARGO_SIN_ESPECIFICO = "Otro / sin cargo específico";

function tieneCargoEspecifico(permisos: PermisosUsuario): boolean {
  return [...permisos.cargos].some((c) => c !== CARGO_SIN_ESPECIFICO);
}

export function puedeAccederFirmasTramite(permisos: PermisosUsuario): boolean {
  if ((permisos.expedientesTramite?.size ?? 0) > 0) return true;
  if (tramitesPorPerfil(permisos)) return tramitesPermite(permisos, "tramites.firmas", "LEER") && permisos.tramites.size > 0;
  return permisos.esAdmin || permisos.tramites.size > 0;
}

export function puedeAsignarFirmantesDocumentoTramite(permisos: PermisosUsuario): boolean {
  if (tramitesPorPerfil(permisos) && tramitesPermite(permisos, "tramites.firmantes", "ACTUALIZAR")) return true;
  return permisos.esAdmin || tieneCargoEspecifico(permisos);
}

export function puedeValidarDocumentoTramite(permisos: PermisosUsuario): boolean {
  if (tramitesPorPerfil(permisos) && tramitesPermite(permisos, "tramites.firmantes", "ACTUALIZAR")) return true;
  return permisos.esAdmin || tieneCargoEspecifico(permisos);
}

export const CARGOS_PLANEADOR = [
  "Coordinador(a) de Evaluación para la Sostenibilidad",
  "Subdirector(a) de Evaluación y Control Ambiental (SEYCA)",
];

export function puedePlanearVisitas(permisos: PermisosUsuario): boolean {
  if (tramitesPorPerfil(permisos) && tramitesPermite(permisos, "tramites.planeador", "ACTUALIZAR")) return true;
  return permisos.esAdmin || CARGOS_PLANEADOR.some((c) => permisos.cargos.has(c));
}

export const CARGO_SUBDIRECTOR_SEYCA = "Subdirector(a) de Evaluación y Control Ambiental (SEYCA)";

/**
 * Cancelar una visita ya cerrada (realizada o no realizada) y eliminar visitas del Planeador: solo
 * el administrador y el Subdirector(a) SEYCA (decisión del usuario). Cancelar una visita aún
 * programada sigue permitido a quien planea las visitas (`puedePlanearVisitas`).
 */
export function puedeAnularVisitas(permisos: PermisosUsuario): boolean {
  return permisos.esAdmin || permisos.cargos.has(CARGO_SUBDIRECTOR_SEYCA);
}

export function puedeEditarFormatosVisita(permisos: PermisosUsuario): boolean {
  if (tramitesPorPerfil(permisos) && tramitesPermite(permisos, "tramites.formatos-visita", "ACTUALIZAR")) return true;
  return permisos.esAdmin || permisos.cargos.has(CARGO_SUBDIRECTOR_SEYCA);
}

/** Con la casilla del módulo apagada en /admin/modulos solo entra el administrador, por la dirección. */
const instrumentosCerrado = (permisos: PermisosUsuario) => !permisos.esAdmin && !enMenu(permisos, "INSTRUMENTOS");

/** Consultar la tasa retributiva facturada y el liquidador. Trae valores y NIT: no se abre a todos los funcionarios. */
export function puedeVerTasaRetributiva(permisos: PermisosUsuario): boolean {
  if (instrumentosCerrado(permisos)) return false;
  if (tienePermiso(permisos, "tasaRetributiva.consulta", "LEER")) return true;
  return permisos.esAdmin || permisos.cargos.has(CARGO_SUBDIRECTOR_SEYCA);
}

/** Cargar los informes de tasa retributiva de un año. */
export function puedeCargarTasaRetributiva(permisos: PermisosUsuario): boolean {
  if (instrumentosCerrado(permisos)) return false;
  if (tienePermiso(permisos, "tasaRetributiva.consulta", "ACTUALIZAR")) return true;
  return permisos.esAdmin;
}

/**
 * Convertir una solicitud de VITAL en trámite (o marcar que no da lugar a uno): solo el
 * administrador y el Subdirector(a) de Evaluación y Control Ambiental (decisión del usuario).
 */
export function puedeConvertirSolicitudVital(permisos: PermisosUsuario): boolean {
  return permisos.esAdmin || permisos.cargos.has(CARGO_SUBDIRECTOR_SEYCA);
}

/** Consultar las solicitudes de VITAL: quien tiene la sección o quien las convierte en trámite. */
export function puedeConsultarVital(permisos: PermisosUsuario): boolean {
  return puedeAccederSeccion(permisos, "VITAL_BASE") || puedeConvertirSolicitudVital(permisos);
}

export function filtroContratistasVisibles(permisos: PermisosUsuario): Prisma.ContratistaWhereInput {
  if (puedeGestionarContratistas(permisos)) return {};
  const propios = [...permisos.asignadoExpedientes, ...permisos.supervisaExpedientes];
  return {
    OR: [
      { expedientes: { some: { id: { in: propios }, eliminado: false } } },
      ...(esPersonalContratacion(permisos) ? [{ expedientes: { none: { eliminado: false } } }] : []),
    ],
  };
}

export function puedeVerContratista(permisos: PermisosUsuario, contratista: { expedientes: { id: string }[] }): boolean {
  if (puedeGestionarContratistas(permisos)) return true;
  if (contratista.expedientes.some((e) => permisos.asignadoExpedientes.has(e.id) || permisos.supervisaExpedientes.has(e.id))) return true;
  return esPersonalContratacion(permisos) && contratista.expedientes.length === 0;
}

export function puedeEditarContratistaMinimo(permisos: PermisosUsuario, contratista: { expedientes: { id: string }[] }): boolean {
  if (puedeGestionarContratistas(permisos)) return true;
  if (!esPersonalContratacion(permisos)) return false;
  return contratista.expedientes.length === 0 || contratista.expedientes.some((e) => permisos.asignadoExpedientes.has(e.id));
}

export function puedeEditarManualDemostracion(permisos: PermisosUsuario, modulo: "SGDEA" | "GECON" | "TRAMITES"): boolean {
  if (modulo === "TRAMITES") return puedeEditarFormatosVisita(permisos);
  return modulo === "GECON" ? puedeGestionarContratistas(permisos) : puedeAdministrarArchivo(permisos);
}

/**
 * Oferente por contratar (23-dic-2026): su único rol en GECON es OFERENTE. Solo entra a «Mis documentos» y a sus
 * solicitudes; no ve el resto de GECON ni los demás módulos.
 */
export function esSoloOferente(p: PermisosUsuario): boolean {
  return !p.esAdmin && p.rolesContratacion.has("OFERENTE") && p.rolesContratacion.size === 1;
}
