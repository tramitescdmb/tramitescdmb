import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { anularRepetidosPortal } from "@/lib/pqrsd-portal";

export const runtime = "nodejs";

/** Anula los radicados repetidos de solicitudes del portal web (conserva el primero de cada una). */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "Solo la administración del SGDEA puede anular radicados repetidos." }, { status: 403 });
  }
  const { anulados } = await anularRepetidosPortal(session.userId);
  const { ip, userAgent } = datosPeticion(req.headers);
  for (const a of anulados) {
    await registrarAuditoriaDoc({
      entidad: "Comunicacion",
      entidadId: a.id,
      accion: "ANULA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `Radicado ${a.radicado} repetido de la solicitud ${a.numero} del portal web; se conserva ${a.conserva}.`,
    }).catch((e) => console.error("auditoría de anulación falló:", e));
  }
  return NextResponse.json({ anulados: anulados.length });
}
