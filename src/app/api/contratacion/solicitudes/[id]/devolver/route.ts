import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { devolverSolicitud } from "@/lib/gecon-solicitudes";

/** El Servidor designado devuelve lo radicado a la Unidad Gestora, con el motivo. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  try {
    await devolverSolicitud(id, String(body?.motivo ?? ""), permisos, session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo devolver." }, { status: 400 });
  }
}
