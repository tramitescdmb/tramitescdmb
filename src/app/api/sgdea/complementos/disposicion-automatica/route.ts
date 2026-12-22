import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/** Activa o desactiva la disposición final automática de una serie. Solo el administrador del sistema; queda en la bitácora. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/complementos", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 400));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!permisos.esAdmin) {
    await registrarAccesoDenegadoAccion("configurar la disposición final automática", "series", session, req.headers);
    return salir("error", "Solo el administrador del sistema configura la disposición final automática.");
  }
  const form = await req.formData();
  const serieId = String(form.get("serieId") ?? "");
  const activa = form.get("activa") === "1";
  const responsable = String(form.get("responsable") ?? "").trim().slice(0, 200);
  const serie = await db.serieDocumental.findUnique({ where: { id: serieId }, select: { codigo: true } });
  if (!serie) return salir("error", "La serie no existe.");
  if (activa && responsable.length < 5) return salir("error", "Indique el nombre y el cargo de quien responde por las actas de la serie.");
  await db.serieDocumental.update({ where: { id: serieId }, data: { disposicionAutomatica: activa, responsableDisposicionAutomatica: responsable || null } });
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "SerieDocumental",
    entidadId: serieId,
    accion: "MODIFICA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Serie ${serie.codigo}: disposición final ${activa ? `automática, responsable ${responsable}` : "manual"}`,
  }).catch(() => {});
  return salir("ok", `Serie ${serie.codigo}: disposición final ${activa ? "automática" : "manual"}.`);
}
