import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { ErrorInforme } from "@/lib/gecon-informe-mes-servidor";
import { guardarObligaciones } from "@/lib/gecon-obligaciones-servidor";

// GECON · Obligaciones específicas del contratista (CD-CPS): las registra el supervisor con el acta de inicio; después del
// primer informe enviado, solo el Jefe de Contratación (decisión del 28-dic-2026).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = (await req.json().catch(() => null)) as { obligaciones?: unknown } | null;
  try {
    await guardarObligaciones(id, body?.obligaciones, permisos, session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorInforme) return NextResponse.json({ error: err.message }, { status: err.estado });
    console.error("Obligaciones del contrato:", err);
    return NextResponse.json({ error: "No se pudieron guardar las obligaciones." }, { status: 500 });
  }
}
