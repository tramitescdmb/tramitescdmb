import type { ModuloAplicativo, NivelAccesoTramite, RolContratacion, RolCorrespondencia, SeccionSoloLectura } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { sincronizarContratistaDeUsuario, vincularSupervisionesDeUsuario } from "@/lib/contratacion";
import { asegurarPerfilesIniciales, matrizDePerfil } from "@/lib/perfiles";
import { normalizarMatriz } from "@/lib/perfiles-catalogo";
import { IDS_MODULOS_USUARIO } from "@/lib/modulos-usuario";
import type { Excepcion } from "@/lib/perfiles-efectivos";
import { denominacionParaFirma, esCargoDePlanta } from "@/lib/denominacion-empleo";

export type { Excepcion };

export type UsuarioConRoles = {
  rol: "ADMIN" | "FUNCIONARIO";
  tramitesAcceso: { nivel: NivelAccesoTramite }[];
  seccionesAcceso: { seccion: SeccionSoloLectura }[];
  rolCorrespondencia: RolCorrespondencia | null;
  rolesContratacion: RolContratacion[];
};

export function clavesSugeridas(u: UsuarioConRoles): string[] {
  if (u.rol === "ADMIN") return ["ADMIN"];
  const claves: string[] = [];
  if (u.tramitesAcceso.some((t) => t.nivel === "EDITAR")) claves.push("TRAMITES:EDITAR");
  else if (u.tramitesAcceso.length > 0) claves.push("TRAMITES:VER");
  if (u.rolCorrespondencia) claves.push(`SGDEA:${u.rolCorrespondencia}`);
  for (const r of u.rolesContratacion) claves.push(`GECON:${r}`);
  for (const s of u.seccionesAcceso) claves.push(`SECCION:${s.seccion}`);
  return claves;
}

const SELECT_ROLES = {
  rol: true,
  tramitesAcceso: { select: { nivel: true } },
  seccionesAcceso: { select: { seccion: true } },
  rolCorrespondencia: true,
  rolesContratacion: true,
} as const;

export async function obtenerPerfilesDeUsuario(usuarioId: string) {
  await asegurarPerfilesIniciales();
  // Quien firma por la casilla de su ficha (p. ej. una cuenta creada después del rol «Firmas») debe verse
  // con ese rol asignado; si no, al guardar sus roles se le quitaría la firma.
  const ficha = await db.usuario.findUnique({ where: { id: usuarioId }, select: { accesoFirma: true } });
  if (ficha?.accesoFirma && !(await rolConcedeFirma(usuarioId))) await sincronizarRolFirmas(usuarioId, true);
  const [usuario, perfiles, asignados, excepciones] = await Promise.all([
    db.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_ROLES }),
    db.perfil.findMany({ where: { activo: true }, include: { permisos: true }, orderBy: { nombre: "asc" } }),
    db.usuarioPerfil.findMany({ where: { usuarioId }, select: { perfilId: true } }),
    db.excepcionPermisoUsuario.findMany({ where: { usuarioId } }),
  ]);
  if (!usuario) return null;
  const sugeridas = new Set(clavesSugeridas(usuario));
  return {
    perfiles: perfiles.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      modulo: p.modulo,
      descripcion: p.descripcion,
      sugerido: p.claveOrigen ? sugeridas.has(p.claveOrigen) : false,
      matriz: matrizDePerfil(p.permisos),
    })),
    asignados: asignados.map((a) => a.perfilId),
    excepciones: excepciones.map((e) => ({
      funcionalidad: e.funcionalidad,
      tipo: e.tipo,
      acciones: normalizarMatriz({ [e.funcionalidad]: e.acciones })[e.funcionalidad] ?? [],
      motivo: e.motivo,
    })),
  };
}

export async function guardarPerfilesDeUsuario(usuarioId: string, perfilIds: string[], excepciones: Excepcion[]) {
  const elegidos = await db.perfil.findMany({ where: { id: { in: perfilIds } }, select: { id: true, claveOrigen: true } });
  const geconBase = elegidos.filter((p) => p.claveOrigen?.startsWith("GECON:")).map((p) => p.claveOrigen);
  if (geconBase.includes("GECON:CONTRATISTA") && geconBase.length > 1) {
    throw new Error("El rol Contratista de GECON no se combina con otros roles de GECON.");
  }
  if (geconBase.includes("GECON:CONTRATISTA")) {
    const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { denominacionEmpleo: true } });
    if (esCargoDePlanta(u?.denominacionEmpleo)) {
      throw new Error(
        `El rol Contratista de GECON no se puede dar a quien tiene el cargo de planta ${denominacionParaFirma(u?.denominacionEmpleo, null)} en su ficha. Si es contratista, cambie primero el cargo en la ficha.`
      );
    }
  }
  const validos = new Set(elegidos.map((p) => p.id));
  const limpias = excepciones
    .map((e) => ({ ...e, acciones: normalizarMatriz({ [e.funcionalidad]: e.acciones })[e.funcionalidad] ?? [] }))
    .filter((e) => e.acciones.length > 0 && (e.tipo === "CONCEDER" || e.tipo === "QUITAR"));
  const unicas = new Map(limpias.map((e) => [`${e.funcionalidad}|${e.tipo}`, e]));
  await db.$transaction([
    db.usuarioPerfil.deleteMany({ where: { usuarioId } }),
    db.usuarioPerfil.createMany({ data: [...validos].map((perfilId) => ({ usuarioId, perfilId })) }),
    db.excepcionPermisoUsuario.deleteMany({ where: { usuarioId } }),
    db.excepcionPermisoUsuario.createMany({
      data: [...unicas.values()].map((e) => ({ usuarioId, funcionalidad: e.funcionalidad, tipo: e.tipo, acciones: e.acciones, motivo: e.motivo })),
    }),
  ]);
  await derivarCamposDesdeRoles(usuarioId);
  return { perfiles: validos.size, excepciones: unicas.size };
}

const MODULO_DE_FUNCIONALIDAD: Record<string, string> = { tramites: "TRAMITES", sgdea: "SGDEA", gecon: "GECON", vital: "VITAL", sinca: "SINCA", negociosVerdes: "NEGOCIOS_VERDES" };
const ORDEN_SGDEA = ["ADMIN_ARCHIVO", "OPERADOR_VENTANILLA", "JEFE_DEPENDENCIA", "FUNCIONARIO_DEPENDENCIA"] as const;

async function derivarCamposDesdeRoles(usuarioId: string) {
  const [asignados, concedidas] = await Promise.all([
    db.usuarioPerfil.findMany({ where: { usuarioId, perfil: { activo: true } }, select: { perfil: { select: { modulo: true, claveOrigen: true } } } }),
    db.excepcionPermisoUsuario.findMany({ where: { usuarioId, tipo: "CONCEDER" }, select: { funcionalidad: true } }),
  ]);
  const claves = new Set(asignados.map((a) => a.perfil.claveOrigen).filter((c): c is string => Boolean(c)));
  const modulos = new Set<string>(asignados.map((a) => a.perfil.modulo).filter((m) => m !== "GENERAL"));
  for (const c of concedidas) {
    const m = MODULO_DE_FUNCIONALIDAD[c.funcionalidad.split(".")[0]!];
    if (m) modulos.add(m);
  }
  const rolSgdea = ORDEN_SGDEA.find((r) => claves.has(`SGDEA:${r}`)) ?? (modulos.has("SGDEA") ? "FUNCIONARIO_DEPENDENCIA" : null);
  const rolesGecon = [...claves].filter((c) => c.startsWith("GECON:")).map((c) => c.slice(6)) as RolContratacion[];
  const secciones = [...claves].filter((c) => c.startsWith("SECCION:")).map((c) => c.slice(8)) as SeccionSoloLectura[];
  const accesoFirma = await rolConcedeFirma(usuarioId);
  await db.$transaction([
    db.usuario.update({
      where: { id: usuarioId },
      // Memorandos y Firmas no son módulos de la ficha (ModuloAplicativo): no se agregan a modulosAcceso.
      data: {
        modulosAcceso: [...modulos].filter((m) => (IDS_MODULOS_USUARIO as readonly string[]).includes(m)) as ModuloAplicativo[],
        rolCorrespondencia: rolSgdea,
        rolesContratacion: rolesGecon,
        accesoFirma,
      },
    }),
    db.usuarioSeccionAcceso.deleteMany({ where: { usuarioId } }),
    db.usuarioSeccionAcceso.createMany({ data: secciones.map((seccion) => ({ usuarioId, seccion })) }),
  ]);
  await sincronizarContratistaDeUsuario(usuarioId);
  await vincularSupervisionesDeUsuario(usuarioId);
}

/**
 * Un funcionario de planta no es contratista. Si la ficha tiene un cargo de planta (Jefe de Oficina,
 * Profesional, etc.) y la cuenta conserva el rol Contratista de GECON (p. ej. porque antes fue
 * contratista), se le quita ese rol y su perfil: si no, sigue contando como contratista en los
 * memorandos masivos, no puede ser destinatario (PARA) ni enviar memorandos. El vínculo con su
 * registro de contratista y sus contratos anteriores no se tocan. Devuelve true si quitó el rol.
 */
export async function quitarRolContratistaSiEsDePlanta(usuarioId: string): Promise<boolean> {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { denominacionEmpleo: true, rolesContratacion: true } });
  if (!u || !esCargoDePlanta(u.denominacionEmpleo) || !u.rolesContratacion.includes("CONTRATISTA")) return false;
  await db.$transaction([
    db.usuarioPerfil.deleteMany({ where: { usuarioId, perfil: { claveOrigen: "GECON:CONTRATISTA" } } }),
    db.usuario.update({ where: { id: usuarioId }, data: { rolesContratacion: u.rolesContratacion.filter((r) => r !== "CONTRATISTA") } }),
  ]);
  return true;
}

const FIRMAR = { funcionalidad: "firmas.firmar", accion: "ACTUALIZAR" } as const;

/** El rol «Firmas» (un perfil con «Firmar» o una excepción que lo concede, sin excepción que lo quite). */
export async function rolConcedeFirma(usuarioId: string): Promise<boolean> {
  const [porPerfil, concedida, quitada] = await Promise.all([
    db.usuarioPerfil.count({ where: { usuarioId, perfil: { activo: true, permisos: { some: { funcionalidad: FIRMAR.funcionalidad, acciones: { has: FIRMAR.accion } } } } } }),
    db.excepcionPermisoUsuario.count({ where: { usuarioId, tipo: "CONCEDER", funcionalidad: FIRMAR.funcionalidad, acciones: { has: FIRMAR.accion } } }),
    db.excepcionPermisoUsuario.count({ where: { usuarioId, tipo: "QUITAR", funcionalidad: FIRMAR.funcionalidad, acciones: { has: FIRMAR.accion } } }),
  ]);
  return (porPerfil > 0 || concedida > 0) && quitada === 0;
}

/**
 * La casilla «Acceso a firma» de la ficha y el rol «Firmas» son lo mismo: al activar la casilla se asigna
 * el rol (y se borra una excepción que quitara la firma); al desactivarla se quita el rol y cualquier
 * perfil o excepción que la conceda deja de contar (se agrega una excepción que la quita si otro
 * perfil propio la da).
 */
export async function sincronizarRolFirmas(usuarioId: string, acceso: boolean): Promise<void> {
  await asegurarPerfilesIniciales();
  const perfil = await db.perfil.findFirst({ where: { claveOrigen: "FIRMAS:FIRMAR" }, select: { id: true } });
  if (acceso) {
    await db.$transaction([
      db.excepcionPermisoUsuario.deleteMany({ where: { usuarioId, tipo: "QUITAR", funcionalidad: FIRMAR.funcionalidad } }),
      ...(perfil ? [db.usuarioPerfil.createMany({ data: [{ usuarioId, perfilId: perfil.id }], skipDuplicates: true })] : []),
    ]);
    return;
  }
  await db.$transaction([
    ...(perfil ? [db.usuarioPerfil.deleteMany({ where: { usuarioId, perfilId: perfil.id } })] : []),
    db.excepcionPermisoUsuario.deleteMany({ where: { usuarioId, tipo: "CONCEDER", funcionalidad: FIRMAR.funcionalidad } }),
  ]);
  if (await rolConcedeFirma(usuarioId)) {
    await db.excepcionPermisoUsuario.upsert({
      where: { usuarioId_funcionalidad_tipo: { usuarioId, funcionalidad: FIRMAR.funcionalidad, tipo: "QUITAR" } },
      create: { usuarioId, funcionalidad: FIRMAR.funcionalidad, tipo: "QUITAR", acciones: [FIRMAR.accion], motivo: "Firma desactivada en la ficha del usuario" },
      update: { acciones: [FIRMAR.accion], motivo: "Firma desactivada en la ficha del usuario" },
    });
  }
}
