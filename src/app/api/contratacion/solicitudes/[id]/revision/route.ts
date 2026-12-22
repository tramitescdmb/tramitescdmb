import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { revisarDocumentoSolicitud } from "@/lib/gecon-solicitudes";

/** Paso 8: el Servidor designado marca «Cumple» o «No cumple» (con observación) en un documento de la solicitud radicada. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  if (typeof body?.documentoId !== "string" || typeof body?.cumple !== "boolean") {
    return NextResponse.json({ error: "Indique el documento y si cumple." }, { status: 400 });
  }
  try {
    await revisarDocumentoSolicitud(id, body.documentoId, body.cumple, String(body.observacion ?? ""), permisos, session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo guardar la verificación." }, { status: 400 });
  }
}
