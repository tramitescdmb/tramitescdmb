import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { db } from "@/lib/db";
import { invitarOferente, quitarAccesoOferente } from "@/lib/gecon-oferente-acceso";

/** La Unidad Gestora invita al oferente a cargar sus documentos (o reenvía el enlace), o le quita el acceso. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  const actor = await db.usuario.findUniqueOrThrow({ where: { id: session.userId }, select: { id: true, nombre: true } });
  try {
    if (body?.accion === "quitar") {
      await quitarAccesoOferente(id, permisos, actor);
      return NextResponse.json({ ok: true });
    }
    const r = await invitarOferente(id, permisos, actor);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo invitar al oferente." }, { status: 400 });
  }
}
