import { db } from "@/lib/db";
import {
  abrirSesionServicioDirectorio,
  cerrarSesionDirectorioActivo,
  consultaDirectorioDisponible,
  consultarDirectorioPorDocumento,
  consultarDirectorioPorUsuarioRed,
} from "@/lib/directorio-activo";
import { aplicarDirectorio, avisoNombreDistinto, crearUsuarioDeDominio, nombreDistintoEnDirectorio, SELECT_CRUCE } from "@/lib/directorio-usuarios";
import { sincronizarContratistaDeUsuario, vincularPerfilConUsuario } from "@/lib/contratacion";
import { registrarAuditoria } from "@/lib/auditoria";
import { variantesDocumento } from "@/lib/datos-persona";

/**
 * GECON: cruza sus contratistas con el directorio activo y los vincula a su cuenta del SIC.
 * Vive en GECON: la sincronización de usuarios del SIC no toca los contratistas.
 */

export type ResultadoContratistaDominio = { ok: boolean; mensaje: string; vinculado?: boolean; usuarioRed?: string; aviso?: string | null };

export async function sincronizarContratistaConDominio(contratistaId: string, tokenServicio?: string): Promise<ResultadoContratistaDominio> {
  const c = await db.contratista.findUnique({ where: { id: contratistaId } });
  if (!c) return { ok: false, mensaje: "El contratista no existe." };
  if (c.tipoPersona !== "NATURAL") return { ok: false, mensaje: "Las personas jurídicas no tienen cuenta en el dominio." };
  if (!consultaDirectorioDisponible()) return { ok: false, mensaje: "La conexión con el directorio activo no está configurada." };

  let consulta = await consultarDirectorioPorDocumento(c.identificacion, tokenServicio);
  const por: "cedula" | "usuarioRed" = consulta.ok ? "cedula" : "usuarioRed";
  if (!consulta.ok && c.usuarioRed) consulta = await consultarDirectorioPorUsuarioRed(c.usuarioRed, tokenServicio);
  if (!consulta.ok || !consulta.perfil.usuarioRed) {
    return { ok: false, mensaje: "Todavía no está en el dominio CDMB: se sincronizará cuando sistemas cree sus credenciales de red." };
  }
  const perfil = consulta.perfil;
  const usuarioRed = perfil.usuarioRed!.trim().toLowerCase();
  const distinto = nombreDistintoEnDirectorio(perfil, c.nombres, c.apellidos);

  let usuarioId = c.usuarioId;
  if (!usuarioId) {
    const existente = await db.usuario.findFirst({ where: { OR: [{ email: usuarioRed }, { cedulaONit: { in: variantesDocumento(c.identificacion) } }] }, select: { id: true } });
    usuarioId = existente?.id ?? (await crearUsuarioDeDominio(perfil, c.identificacion, ["GECON"]))?.id ?? null;
  }
  if (!usuarioId) return { ok: false, mensaje: `No se pudo crear el usuario ${usuarioRed} en la plataforma.` };

  const u = await db.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: SELECT_CRUCE });
  const { aviso: avisoUsuario } = await aplicarDirectorio(u, { perfil, por });
  const aviso = distinto ? avisoNombreDistinto(perfil, c.nombreORazonSocial) : avisoUsuario;
  let vinculado = Boolean(c.usuarioId);
  if (!c.usuarioId) vinculado = await vincularPerfilConUsuario(c, usuarioId);
  if (vinculado) await sincronizarContratistaDeUsuario(usuarioId);
  await db.contratista.update({ where: { id: c.id }, data: { usuarioRed } });
  if (!c.usuarioId && vinculado) {
    await registrarAuditoria({
      tipo: "USUARIO_ACTUALIZADO",
      descripcion: `El contratista ${c.nombreORazonSocial} (C.C. ${c.identificacion}) quedó vinculado a su cuenta del dominio ${usuarioRed} con los datos del directorio activo.`,
      usuarioId,
    });
  }
  return {
    ok: true,
    vinculado,
    usuarioRed,
    aviso,
    mensaje: [
      vinculado
        ? `Sincronizado con el dominio: usuario de red ${usuarioRed}, datos actualizados en el contratista y en Usuarios.`
        : `Se encontró la cuenta ${usuarioRed}, pero no se pudo vincular: ese usuario tiene otro rol en GECON o un documento distinto.`,
      aviso,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Contratistas de GECON sin cuenta vinculada: los que ya están en el dominio quedan vinculados. */
export async function sincronizarContratistasConDominio(): Promise<{ pendientes: number; vinculados: number; mensaje?: string }> {
  const contratistas = await db.contratista.findMany({ where: { usuarioId: null, tipoPersona: "NATURAL" }, select: { id: true } });
  const r = { pendientes: contratistas.length, vinculados: 0 };
  if (contratistas.length === 0 || !consultaDirectorioDisponible()) return r;
  const sesion = await abrirSesionServicioDirectorio();
  if (!sesion.ok) return { ...r, mensaje: sesion.mensaje };
  try {
    for (const c of contratistas) {
      try {
        const resultado = await sincronizarContratistaConDominio(c.id, sesion.token);
        if (resultado.vinculado) {
          r.vinculados++;
          r.pendientes--;
        }
      } catch (err) {
        console.error(`GECON, directorio: falló el contratista ${c.id}:`, err);
      }
    }
  } finally {
    await cerrarSesionDirectorioActivo(sesion.token).catch(() => {});
  }
  return r;
}
