import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { crearSolicitudContrato, leerDatosSolicitud } from "@/lib/gecon-solicitudes";

/** La Unidad Gestora crea una solicitud de contrato de prestación de servicios. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    const id = await crearSolicitudContrato(leerDatosSolicitud(body), permisos, session.userId);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo crear la solicitud." }, { status: 400 });
  }
}
