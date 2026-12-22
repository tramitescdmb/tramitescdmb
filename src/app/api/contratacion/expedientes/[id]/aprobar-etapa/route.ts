import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAprobarEtapaContratacion, esSuPropioContrato, MENSAJE_PROPIO_CONTRATO } from "@/lib/permisos";
import { aprobarEtapaContratacion, FaltanRequisitosError } from "@/lib/contratacion";
import { SinEnlaceSecopError } from "@/lib/gecon-secop-enlace";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (esSuPropioContrato(permisos, { id })) {
    return NextResponse.json({ error: MENSAJE_PROPIO_CONTRATO }, { status: 403 });
  }
  if (!puedeAprobarEtapaContratacion(permisos)) {
    return NextResponse.json({ error: "Solo el administrador o el jefe de contratación pueden aprobar el paso de etapa." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  try {
    await aprobarEtapaContratacion(
      id,
      session.userId,
      typeof body?.comentario === "string" ? body.comentario : null,
      typeof body?.etapa === "string" ? body.etapa : undefined,
      { motivoSinEnlaceSecop: typeof body?.motivoSinEnlaceSecop === "string" ? body.motivoSinEnlaceSecop : null }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof SinEnlaceSecopError) {
      return NextResponse.json({ error: err.message, sinEnlaceSecop: true }, { status: 409 });
    }
    if (err instanceof FaltanRequisitosError) {
      return NextResponse.json({ error: err.message, faltantes: err.faltantes }, { status: 409 });
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo aprobar la etapa." }, { status: 400 });
  }
}
