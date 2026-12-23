import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { registrarAutorizacionOferente, solicitudesSinAutorizacion } from "@/lib/gecon-oferente-acceso";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { autorizaOferente?: boolean } | null;

  // El oferente invitado debe autorizar la consulta de antecedentes y el tratamiento de datos (23-dic-2026).
  if ((await solicitudesSinAutorizacion(session.userId)).length > 0) {
    if (body?.autorizaOferente !== true) {
      return NextResponse.json({ error: "Marque las dos autorizaciones para continuar." }, { status: 400 });
    }
    await registrarAutorizacionOferente(session.userId, datosPeticion(req.headers));
  }

  await db.usuario.update({
    where: { id: session.userId },
    data: { terminosAceptadosEn: new Date() },
  });

  return NextResponse.json({ ok: true });
}
