import { db } from "@/lib/db";
import { obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { mensajeDeNotificacion } from "@/lib/notificaciones";
import { parametros, programarAvisos, type Aviso } from "@/lib/avisos-correo";

/**
 * Avisos inmediatos al administrador (MoReq 6.13 y 6.17). Ninguna dirección queda en el código: los
 * destinatarios son las cuentas con rol de administrador (y de archivo, para las fallas de operaciones
 * archivísticas) más el correo de alertas del sistema, que se edita en Administración → Correo institucional →
 * Notificaciones (y, si se define, ALERTAS_SISTEMA_CORREO en el .env del servidor).
 * Cada aviso se enciende o apaga en Administración → Correo institucional (matriz de notificaciones).
 */

const VENTANA_FALLA_MS = 10 * 60_000;

function separar(texto: string | null | undefined): string[] {
  return (texto ?? "")
    .split(/[;,\s]+/)
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c.includes("@"));
}

export async function correosAlertasSistema(): Promise<string[]> {
  const { alertasSistemaCorreo } = await parametros().catch(() => ({ alertasSistemaCorreo: null }));
  return [...new Set([...separar(alertasSistemaCorreo), ...separar(process.env.ALERTAS_SISTEMA_CORREO)])];
}

async function administradores(incluirArchivo: boolean): Promise<string[]> {
  const usuarios = await db.usuario.findMany({ where: { activo: true }, select: { id: true, rol: true } });
  const admins = usuarios.filter((u) => u.rol === "ADMIN").map((u) => u.id);
  if (!incluirArchivo) return admins;
  const otros = usuarios.filter((u) => u.rol !== "ADMIN");
  const permisos = await Promise.all(otros.map((u) => obtenerPermisosUsuario(u.id).catch(() => null)));
  return [...admins, ...otros.filter((_, i) => permisos[i] && puedeAdministrarArchivo(permisos[i]!)).map((u) => u.id)];
}

function cuando(fecha: Date) {
  return fecha.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" });
}

/** Una falla por operación cada 10 minutos: la clave del envío agrupa las repetidas en ese lapso. */
export function avisarFallaCritica(datos: { operacion: string; entidad: string; entidadId: string; mensaje: string }) {
  const ahora = new Date();
  const ventana = Math.floor(ahora.getTime() / VENTANA_FALLA_MS);
  programarAvisos(["PLATAFORMA.FALLA_CRITICA"], async (): Promise<Aviso> => ({
    evento: "FALLA_CRITICA",
    modulo: "PLATAFORMA",
    clave: `falla-critica:${datos.operacion.slice(0, 80)}:${ventana}`,
    usuarioIds: await administradores(true),
    correos: await correosAlertasSistema(),
    ...mensajeDeNotificacion("FALLA_CRITICA", {
      titulo: `Falla crítica del sistema · ${datos.operacion}`,
      mensaje: `Falló «${datos.operacion}» (${datos.entidad} ${datos.entidadId}) el ${cuando(ahora)}: la operación se revirtió y quedó en la bitácora como error de ejecución. Detalle: ${datos.mensaje.slice(0, 300)}`,
      enlace: "/correspondencia/reportes",
    }),
  }));
}

export function avisarCuentaBloqueada(datos: { cuenta: string; intentos: number; minutos: number; ip: string | null }) {
  const ahora = new Date();
  programarAvisos(["PLATAFORMA.CUENTA_BLOQUEADA"], async (): Promise<Aviso> => ({
    evento: "CUENTA_BLOQUEADA",
    modulo: "PLATAFORMA",
    clave: `cuenta-bloqueada:${datos.cuenta}:${ahora.toISOString().slice(0, 16)}`,
    usuarioIds: await administradores(false),
    correos: await correosAlertasSistema(),
    ...mensajeDeNotificacion("CUENTA_BLOQUEADA", {
      titulo: `Cuenta bloqueada por intentos fallidos · ${datos.cuenta}`,
      mensaje: `La cuenta ${datos.cuenta} quedó bloqueada ${datos.minutos} minutos tras ${datos.intentos} intentos fallidos de inicio de sesión el ${cuando(ahora)}${datos.ip ? ` desde la dirección ${datos.ip}` : ""}. Si no fue usted, revise la bitácora de seguridad.`,
      enlace: "/usuarios",
    }),
  }));
}
