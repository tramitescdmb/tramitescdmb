import { NextRequest, NextResponse } from "next/server";
import { registrarAuditoria } from "@/lib/auditoria";
import { verificarSesion } from "@/lib/permisos";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { solicitarSincronizacion } from "@/lib/red-monitoreo-sincronizacion";

export async function POST(req: NextRequest) {
  const [sesion, { sincroniza }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !sincroniza) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  if (await solicitarSincronizacion(sesion.nombre)) {
    await registrarAuditoria({ tipo: "CONFIGURACION_ACTUALIZADA", descripcion: `${sesion.nombre} solicitó la sincronización de la Red de monitoreo con Oracle.`, usuarioId: sesion.userId });
  }
  return NextResponse.redirect(new URL("/red-monitoreo/sincronizacion", req.url), { status: 303 });
}
