import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { enviarPropuesta } from "@/lib/gecon-propuesta";
import { avisarPropuestaEnviada } from "@/lib/gecon-propuesta-avisos";

/** Envía la propuesta firmada y la aceptación de los documentos (pasos 14 y 15): constancia y paso del flujo. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  try {
    const r = await enviarPropuesta(id, session.userId, datosPeticion(req.headers));
    avisarPropuestaEnviada(id, session.userId);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo enviar la propuesta." }, { status: 400 });
  }
}
