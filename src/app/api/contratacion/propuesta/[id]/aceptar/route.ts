import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { aceptarDocumento } from "@/lib/gecon-propuesta";

/** Paso 15: el oferente acepta un documento cargado a su nombre, con observación opcional. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const documentoId = body?.documentoId ? String(body.documentoId) : "";
  if (!documentoId) return NextResponse.json({ error: "Falta el documento." }, { status: 400 });
  try {
    await aceptarDocumento(id, documentoId, typeof body?.observacion === "string" ? body.observacion : null, session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo aceptar el documento." }, { status: 400 });
  }
}
