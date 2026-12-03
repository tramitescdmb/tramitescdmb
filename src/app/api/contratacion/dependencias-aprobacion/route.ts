import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarGecon } from "@/lib/permisos";
import { guardarAprobacionesContrato } from "@/lib/gecon-dependencias-aprobacion";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeAdministrarGecon(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "Solo el administrador o el jefe de la Oficina de Contratación configuran quién aprueba." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { cambios?: unknown } | null;
  const cambios: Record<string, string | null> = {};
  if (body?.cambios && typeof body.cambios === "object") {
    for (const [k, v] of Object.entries(body.cambios as Record<string, unknown>)) {
      if (typeof k === "string" && (v === null || typeof v === "string")) cambios[k] = v ? String(v) : null;
    }
  }
  try {
    const guardados = await guardarAprobacionesContrato(cambios, session.userId);
    return NextResponse.json({ ok: true, guardados });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo guardar." }, { status: 400 });
  }
}
