import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { aceptarSolicitud } from "@/lib/gecon-solicitudes";

/** El Servidor designado acepta lo radicado: se numera, se le asigna el código de proceso y se reparte al profesional líder. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  try {
    const r = await aceptarSolicitud(id, String(body?.profesionalLiderId ?? ""), permisos, session.userId);
    return NextResponse.json(r);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo aceptar." }, { status: 400 });
  }
}
