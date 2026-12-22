import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeVerExpedienteContractual } from "@/lib/permisos";
import { pedirCuentaDominio, puedePedirCuentaDominio } from "@/lib/gecon-cuenta-dominio";

/** Pide a la Mesa de Ayuda la cuenta de dominio del contratista de un contrato CD-CPS (GLPI o, si no responde, correo). */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const [permisos, exp] = await Promise.all([
    obtenerPermisosUsuario(session.userId),
    db.expedienteContractual.findUnique({ where: { id }, select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, eliminado: true, esSolicitud: true } }),
  ]);
  if (!exp || exp.eliminado || exp.esSolicitud) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
  if (!puedeVerExpedienteContractual(permisos, exp) || !puedePedirCuentaDominio(permisos, exp)) {
    return NextResponse.json({ error: "Piden la cuenta de dominio el profesional líder, el Jefe de la Oficina de Contratación o el Servidor designado." }, { status: 403 });
  }
  const r = await pedirCuentaDominio(id, session.userId);
  const status = r.estado === "PEDIDA_GLPI" || r.estado === "PEDIDA_CORREO" ? 200 : r.estado === "FALLIDA" ? 502 : 409;
  return NextResponse.json({ estado: r.estado, mensaje: r.mensaje }, { status });
}
