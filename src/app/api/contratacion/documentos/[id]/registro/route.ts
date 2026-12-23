import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { guardarDatosRegistro } from "@/lib/gecon-registros-hv-servidor";

/** Guarda los datos de un registro de la hoja de vida del oferente (educación, idiomas o experiencia), como en el SIGEP II. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    const datos = await guardarDatosRegistro(id, body, permisos, session.userId, datosPeticion(req.headers));
    return NextResponse.json({ ok: true, datos });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudieron guardar los datos." }, { status: 400 });
  }
}
