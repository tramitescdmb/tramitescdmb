/**
 * GECON · El oferente carga sus propios documentos (23-dic-2026).
 *
 * La Unidad Gestora lo invita desde la solicitud: GECON crea (o reutiliza, por la cédula) una cuenta temporal del SIC
 * con el perfil «GECON — Oferente (por contratar)», la liga a la solicitud por 15 días y le envía al correo un enlace de
 * un solo uso (72 horas) para que él mismo defina su contraseña. Con ella entra solo a «Mis documentos» y carga en las
 * casillas del oferente mientras la solicitud está en preparación o devuelta. La Unidad Gestora puede seguir cargando
 * por él. Si la persona ya tiene cuenta de dominio, entra con ella y no se le crea nada.
 *
 * Al contratarse, la cuenta temporal pasa a la de dominio como cualquier contratista (directorio-usuarios.ts).
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { asignarRolBase } from "@/lib/perfiles";
import { registrarAuditoria } from "@/lib/auditoria";
import { registrarEventoContratacion } from "@/lib/contratacion";
import { variantesDocumento } from "@/lib/datos-persona";
import { correoValido, escaparHtml, parametros, urlBasePlataforma } from "@/lib/avisos-correo";
import { enviarCorreo, plantillaCorreo } from "@/lib/correo-microsoft";
import { formatearFechaLarga } from "@/lib/fecha";
import { hashPassword } from "@/lib/password";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { validarPoliticaPassword } from "@/lib/password-policy";
import { obtenerSolicitud, paraPermisos } from "@/lib/gecon-solicitudes";
import { EVENTO_AUTORIZACION_OFERENTE, esUnidadGestoraDe, puedeGestionarSolicitud } from "@/lib/gecon-solicitud";
export { EVENTO_AUTORIZACION_OFERENTE };
import type { PermisosUsuario } from "@/lib/permisos";

export const DIAS_ACCESO_OFERENTE = 15;
export const HORAS_ENLACE_OFERENTE = 72;
export const RUTA_ACCESO_OFERENTE = "/acceso-oferente";
export const RUTA_MIS_DOCUMENTOS = "/contratacion/mis-documentos";
const SIN_CONTRASENA_LOCAL = "directorio-activo:sin-contrasena-local";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Cuenta temporal de oferente: entra con correo y contraseña del SIC (no con el directorio activo). */
export function esCuentaDeOferente(u: { cuentaTemporal: boolean; directorioActivo: boolean; rolesContratacion: readonly string[] }): boolean {
  return u.cuentaTemporal && !u.directorioActivo && u.rolesContratacion.includes("OFERENTE");
}

/** Solicitudes en las que esta persona tiene hoy el acceso de oferente. */
export async function accesosVigentesDeOferente(usuarioId: string) {
  return db.solicitudContrato.findMany({
    where: { oferenteUsuarioId: usuarioId, oferenteAccesoHasta: { gt: new Date() }, expediente: { eliminado: false } },
    select: { expedienteId: true, oferenteAccesoHasta: true },
  });
}

export type EstadoInvitacion = {
  invitadoEn: Date | null;
  accesoHasta: Date | null;
  vigente: boolean;
  /** Si ya definió la contraseña (usó un enlace) o entra con su cuenta de dominio. */
  yaEntro: boolean;
  conCuentaDeDominio: boolean;
};

export async function estadoInvitacion(expedienteId: string): Promise<EstadoInvitacion | null> {
  const s = await db.solicitudContrato.findUnique({
    where: { expedienteId },
    select: {
      oferenteInvitadoEn: true,
      oferenteAccesoHasta: true,
      oferenteUsuario: { select: { directorioActivo: true, cuentaTemporal: true, enlacesAccesoOferente: { where: { usadoEn: { not: null } }, select: { id: true }, take: 1 } } },
    },
  });
  if (!s?.oferenteInvitadoEn) return null;
  const dominio = Boolean(s.oferenteUsuario?.directorioActivo && !s.oferenteUsuario.cuentaTemporal);
  return {
    invitadoEn: s.oferenteInvitadoEn,
    accesoHasta: s.oferenteAccesoHasta,
    vigente: Boolean(s.oferenteAccesoHasta && s.oferenteAccesoHasta > new Date()),
    yaEntro: dominio || (s.oferenteUsuario?.enlacesAccesoOferente.length ?? 0) > 0,
    conCuentaDeDominio: dominio,
  };
}

async function cuentaDelOferente(datos: { nombre: string; documento: string; correo: string }, actor: { id: string; nombre: string }) {
  const existente = await db.usuario.findFirst({
    where: { cedulaONit: { in: variantesDocumento(datos.documento) } },
    select: { id: true, email: true, activo: true, cuentaTemporal: true, directorioActivo: true, rolesContratacion: true, rol: true, correoNotificacion: true },
  });
  if (existente) {
    if (existente.rol === "ADMIN") throw new Error("Ese número de documento es de una cuenta de administración: invite al oferente con otro correo o pida ayuda a TI.");
    if (!existente.activo) throw new Error("Ya existe una cuenta inactiva con ese número de documento: pida a TI que la revise.");
    const dominio = existente.directorioActivo && !existente.cuentaTemporal;
    if (!dominio) {
      const otro = await db.usuario.findFirst({ where: { correoNotificacion: datos.correo, id: { not: existente.id } }, select: { id: true } });
      if (otro) throw new Error("Ese correo ya lo usa otra persona en el SIC.");
      await db.usuario.update({
        where: { id: existente.id },
        data: {
          correoNotificacion: datos.correo,
          rolesContratacion: [...new Set([...existente.rolesContratacion, "OFERENTE" as const])],
          modulosAcceso: { set: ["GECON"] },
        },
      });
      await asignarRolBase(existente.id, "GECON:OFERENTE");
    }
    return { usuarioId: existente.id, dominio, usuarioRed: dominio ? existente.email : null };
  }
  if (await db.usuario.findFirst({ where: { OR: [{ email: datos.correo }, { correoNotificacion: datos.correo }] }, select: { id: true } })) {
    throw new Error("Ese correo ya lo usa otra persona en el SIC.");
  }
  const identificador = `temporal.${datos.documento.replace(/\D/g, "")}`;
  const creado = await db.usuario.create({
    data: {
      email: identificador,
      nombre: datos.nombre,
      cedulaONit: datos.documento,
      correoNotificacion: datos.correo,
      passwordHash: SIN_CONTRASENA_LOCAL,
      cuentaTemporal: true,
      modulosAcceso: ["GECON"],
      rolesContratacion: ["OFERENTE"],
      accesoFirma: false,
    },
    select: { id: true },
  });
  await asignarRolBase(creado.id, "GECON:OFERENTE");
  await registrarAuditoria({
    tipo: "USUARIO_CREADO",
    descripcion: `${actor.nombre} invitó desde GECON a ${datos.nombre} (oferente) a cargar sus documentos: cuenta temporal ${identificador}.`,
    usuarioId: actor.id,
  });
  return { usuarioId: creado.id, dominio: false, usuarioRed: null };
}

async function enviarInvitacion(a: {
  para: string;
  nombre: string;
  numeroSolicitud: string;
  objeto: string;
  dependencia: string;
  accesoHasta: Date;
  enlace: string | null;
  usuarioRed: string | null;
  base: string;
}) {
  const cuerpo = `<p>Hola, ${escaparHtml(a.nombre)}:</p>
<p>La ${escaparHtml(a.dependencia)} de la CDMB lo invita a cargar en el SIC los documentos de su hoja de vida para la solicitud
<strong>${escaparHtml(a.numeroSolicitud)}</strong> (${escaparHtml(a.objeto.slice(0, 180))}).</p>
${
  a.enlace
    ? `<p><strong>1.</strong> Con el botón de abajo defina su contraseña. El enlace sirve una sola vez y vence en ${HORAS_ENLACE_OFERENTE} horas. Por seguridad, la CDMB no le envía ninguna contraseña: usted la define.</p>
<p><strong>2.</strong> Entre al SIC en <a href="${escaparHtml(a.base)}/login">${escaparHtml(a.base)}/login</a>: en «Tipo de conexión» elija <strong>«Oferente invitado (correo personal)»</strong>; su usuario es este correo (${escaparHtml(a.para)}) o su número de documento, y la contraseña es la que definió.</p>`
    : `<p><strong>1.</strong> Entre al SIC en <a href="${escaparHtml(a.base)}/login">${escaparHtml(a.base)}/login</a> con su usuario de red de la CDMB (${escaparHtml(a.usuarioRed ?? "")}) y su contraseña, eligiendo «Directorio activo CDMB».</p>`
}
<p><strong>${a.enlace ? "3" : "2"}.</strong> La primera vez que entre se le pedirá autorizar la consulta de sus antecedentes y el tratamiento de sus datos personales (Ley 1581 de 2012). Luego, en «Mis documentos», abra la solicitud y cargue cada documento en su casilla.</p>
<p>Su acceso para cargar estará abierto hasta el <strong>${escaparHtml(formatearFechaLarga(a.accesoHasta))}</strong>. Cargue cada documento en PDF (máximo 2 MB por archivo) y complete los datos de cada estudio y experiencia como en el SIGEP II. Si tiene dudas, comuníquese con la dependencia que lo invitó.</p>
<p>Si no esperaba este correo, ignórelo.</p>`;
  return enviarCorreo({
    para: [a.para],
    asunto: `CDMB · Cargue sus documentos para la solicitud ${a.numeroSolicitud}`,
    html: plantillaCorreo("Cargue sus documentos en el SIC", cuerpo, { texto: a.enlace ? "Definir mi contraseña" : "Entrar al SIC", url: a.enlace ?? `${a.base}/login` }),
  });
}

/**
 * Invita (o vuelve a invitar) al oferente de la solicitud: abre su acceso por 15 días y le envía el enlace. Solo la
 * Unidad Gestora de la dependencia (o el administrador), mientras la solicitud está en preparación o devuelta.
 */
export async function invitarOferente(expedienteId: string, permisos: PermisosUsuario, actor: { id: string; nombre: string }) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeGestionarSolicitud(permisos, paraPermisos(s))) throw new Error("Solo la Unidad Gestora invita al oferente, mientras la solicitud está en preparación o devuelta.");
  const nombre = s.oferenteNombre?.trim();
  const documento = s.oferenteDocumento?.trim();
  const correo = s.oferenteCorreo?.trim().toLowerCase();
  if (!nombre || !documento) throw new Error("Registre primero el nombre y el número de documento del oferente.");
  if (!correoValido(correo)) throw new Error("Registre primero el correo personal del oferente.");
  const base = urlBasePlataforma((await parametros()).urlPlataforma);
  if (!base) throw new Error("Falta la dirección de la plataforma (Administración → Correo) para armar el enlace.");

  const cuenta = await cuentaDelOferente({ nombre, documento, correo: correo! }, actor);
  const ahora = new Date();
  const accesoHasta = new Date(ahora.getTime() + DIAS_ACCESO_OFERENTE * 86_400_000);
  await db.solicitudContrato.update({
    where: { expedienteId },
    data: { oferenteUsuarioId: cuenta.usuarioId, oferenteInvitadoEn: ahora, oferenteAccesoHasta: accesoHasta },
  });

  let enlace: string | null = null;
  if (!cuenta.dominio) {
    // Un enlace nuevo deja sin efecto los anteriores que no se usaron.
    await db.enlaceAccesoOferente.deleteMany({ where: { usuarioId: cuenta.usuarioId, usadoEn: null } });
    const token = randomBytes(32).toString("base64url");
    await db.enlaceAccesoOferente.create({
      data: { usuarioId: cuenta.usuarioId, tokenHash: hashToken(token), expiraEn: new Date(ahora.getTime() + HORAS_ENLACE_OFERENTE * 3_600_000), creadoPorId: actor.id },
    });
    enlace = `${base}${RUTA_ACCESO_OFERENTE}/${token}`;
  }
  const envio = await enviarInvitacion({
    para: correo!,
    nombre,
    numeroSolicitud: s.expediente.numero,
    objeto: s.expediente.objeto,
    dependencia: s.expediente.dependenciaSolicitante?.nombre ?? "dependencia",
    accesoHasta,
    enlace,
    usuarioRed: cuenta.usuarioRed,
    base,
  });
  await registrarEventoContratacion(
    expedienteId,
    "OFERENTE_INVITADO",
    `${actor.nombre} invitó al oferente ${nombre} a cargar sus documentos hasta el ${formatearFechaLarga(accesoHasta)}${cuenta.dominio ? " (con su cuenta de dominio)" : ""}.${envio.ok ? "" : ` El correo no salió: ${envio.mensaje}`}`,
    actor.id
  );
  return { accesoHasta, correoEnviado: envio.ok, mensajeCorreo: envio.ok ? null : envio.mensaje, conCuentaDeDominio: cuenta.dominio };
}

/** La Unidad Gestora le quita el acceso al oferente (los enlaces sin usar quedan sin efecto). */
export async function quitarAccesoOferente(expedienteId: string, permisos: PermisosUsuario, actor: { id: string; nombre: string }) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!(permisos.esAdmin || esUnidadGestoraDe(permisos, s.expediente.dependenciaSolicitanteId))) throw new Error("Solo la Unidad Gestora quita el acceso del oferente.");
  const actual = await db.solicitudContrato.findUnique({ where: { expedienteId }, select: { oferenteUsuarioId: true } });
  await db.solicitudContrato.update({ where: { expedienteId }, data: { oferenteAccesoHasta: new Date() } });
  if (actual?.oferenteUsuarioId) await db.enlaceAccesoOferente.deleteMany({ where: { usuarioId: actual.oferenteUsuarioId, usadoEn: null } });
  await registrarEventoContratacion(expedienteId, "OFERENTE_ACCESO_QUITADO", `${actor.nombre} le quitó al oferente el acceso para cargar sus documentos.`, actor.id);
}

export type ResultadoEnlace = { ok: true; correo: string } | { ok: false; mensaje: string };

/** Revisa el enlace sin usarlo (para mostrar el formulario). */
export async function revisarEnlace(token: string): Promise<{ ok: true; nombre: string; correo: string } | { ok: false; mensaje: string }> {
  const e = await db.enlaceAccesoOferente.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiraEn: true, usadoEn: true, usuario: { select: { nombre: true, activo: true, correoNotificacion: true } } },
  });
  if (!e || !e.usuario.activo) return { ok: false, mensaje: "El enlace no es válido. Pida a la Unidad Gestora que le envíe uno nuevo." };
  if (e.usadoEn) return { ok: false, mensaje: "Este enlace ya se usó. Entre al SIC con su correo y la contraseña que definió." };
  if (e.expiraEn < new Date()) return { ok: false, mensaje: "El enlace venció. Pida a la Unidad Gestora que le envíe uno nuevo." };
  return { ok: true, nombre: e.usuario.nombre, correo: e.usuario.correoNotificacion ?? "" };
}

/** El oferente define su contraseña con el enlace (una sola vez). */
export async function definirContrasenaOferente(token: string, password: string, confirmacion: string): Promise<ResultadoEnlace> {
  const revisado = await revisarEnlace(token);
  if (!revisado.ok) return revisado;
  if (password !== confirmacion) return { ok: false, mensaje: "Las dos contraseñas no coinciden." };
  const problema = validarPoliticaPassword(password, await getConfiguracionSitio());
  if (problema) return { ok: false, mensaje: problema };
  const e = await db.enlaceAccesoOferente.findUniqueOrThrow({ where: { tokenHash: hashToken(token) }, select: { id: true, usuarioId: true } });
  const { count } = await db.enlaceAccesoOferente.updateMany({ where: { id: e.id, usadoEn: null }, data: { usadoEn: new Date() } });
  if (count === 0) return { ok: false, mensaje: "Este enlace ya se usó." };
  await db.usuario.update({ where: { id: e.usuarioId }, data: { passwordHash: await hashPassword(password), passwordCambiadaEn: new Date() } });
  await registrarAuditoria({ tipo: "USUARIO_ACTUALIZADO", descripcion: `El oferente ${revisado.nombre} definió su contraseña con el enlace de invitación.`, usuarioId: e.usuarioId });
  return { ok: true, correo: revisado.correo };
}

/** Para el ingreso: la cuenta de oferente que corresponde a lo escrito (su correo o su número de documento). */
export async function buscarCuentaDeOferente(identidad: string) {
  const t = identidad.trim().toLowerCase();
  if (!t) return null;
  return db.usuario.findFirst({
    where: {
      cuentaTemporal: true,
      directorioActivo: false,
      rolesContratacion: { has: "OFERENTE" },
      OR: [{ correoNotificacion: t }, { cedulaONit: { in: variantesDocumento(t) } }],
    },
    include: { cargoAsignaciones: { include: { cargo: true } } },
  });
}

// ───────────── Autorización del oferente al primer ingreso (23-dic-2026) ─────────────

/** Versión del texto: si cambia, el historial deja ver qué texto autorizó cada oferente. */
export const VERSION_AUTORIZACION_OFERENTE = "2026-12-23";
export const TEXTO_AUTORIZACION_ANTECEDENTES =
  "Autorizo a la CDMB a consultar, para este proceso de contratación, mis antecedentes disciplinarios (Procuraduría General de la Nación y consejo profesional), fiscales (Contraloría General de la República), judiciales (Policía Nacional), el Registro Nacional de Medidas Correctivas, el Registro de Deudores Alimentarios Morosos (REDAM) y las inhabilidades por delitos sexuales contra menores de 18 años (Ley 1918 de 2018), y a verificar la información y los soportes de mi hoja de vida.";
export const TEXTO_AUTORIZACION_DATOS =
  "Autorizo a la CDMB a recolectar, almacenar, usar y tratar mis datos personales y los documentos que cargue, con la finalidad de adelantar el proceso de contratación y, si se celebra, la ejecución del contrato, conforme a la Ley 1581 de 2012 y a su política de tratamiento de datos personales. Sé que puedo conocer, actualizar, rectificar y suprimir mis datos y revocar esta autorización.";

/** Solicitudes vigentes de este oferente en las que aún no ha dado la autorización. */
export async function solicitudesSinAutorizacion(usuarioId: string): Promise<string[]> {
  const vigentes = await accesosVigentesDeOferente(usuarioId);
  if (vigentes.length === 0) return [];
  const autorizadas = await db.eventoContratacion.findMany({
    where: { tipo: EVENTO_AUTORIZACION_OFERENTE, usuarioId, expedienteId: { in: vigentes.map((v) => v.expedienteId) } },
    select: { expedienteId: true },
  });
  const ya = new Set(autorizadas.map((a) => a.expedienteId));
  return vigentes.map((v) => v.expedienteId).filter((id) => !ya.has(id));
}

/** Registra la autorización (antecedentes y datos personales) en cada solicitud pendiente, con la fecha y la IP. */
export async function registrarAutorizacionOferente(usuarioId: string, peticion: { ip: string | null; userAgent: string | null }) {
  const pendientes = await solicitudesSinAutorizacion(usuarioId);
  const detalle = `El oferente autorizó la consulta de sus antecedentes y el tratamiento de sus datos personales (texto ${VERSION_AUTORIZACION_OFERENTE}${peticion.ip ? `, IP ${peticion.ip}` : ""}).`;
  for (const expedienteId of pendientes) await registrarEventoContratacion(expedienteId, EVENTO_AUTORIZACION_OFERENTE, detalle, usuarioId);
  if (pendientes.length > 0) {
    await registrarAuditoria({ tipo: "USUARIO_ACTUALIZADO", descripcion: `${detalle} ${TEXTO_AUTORIZACION_ANTECEDENTES} ${TEXTO_AUTORIZACION_DATOS}`, usuarioId });
  }
  return pendientes.length;
}

export const MENSAJE_FALTA_AUTORIZACION = "Antes de cargar, autorice la consulta de sus antecedentes y el tratamiento de sus datos personales (recargue la página).";
