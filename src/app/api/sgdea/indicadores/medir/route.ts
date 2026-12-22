import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { medirTiempos, PROCESO_MEDICION } from "@/lib/indicadores-servicio";

export const maxDuration = 180;

/** Botón «Medir tiempos ahora» de Indicadores de servicio: mide búsquedas y funciones con la sesión de quien lo pulsa. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoAccion("medir los tiempos de respuesta", "indicadores", session, req.headers);
    return NextResponse.json({ error: "Solo el administrador de archivo mide los indicadores de servicio." }, { status: 403 });
  }
  const cookie = req.headers.get("cookie") ?? "";
  const ejecucion = await db.ejecucionProceso.create({ data: { proceso: PROCESO_MEDICION, origen: "manual", ejecutadoPorId: session.userId } });
  try {
    const r = await medirTiempos(cookie);
    await db.ejecucionProceso.update({ where: { id: ejecucion.id }, data: { fin: new Date(), ok: r.cumple, resumen: JSON.stringify(r) } });
    const { ip, userAgent } = datosPeticion(req.headers);
    await registrarAuditoriaDoc({
      entidad: "IndicadoresServicio",
      entidadId: ejecucion.id,
      accion: "LEE",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `Medición de tiempos de respuesta: ${r.rutas.filter((x) => x.cumple).length} de ${r.rutas.length} cumplen su límite (${r.volumen.comunicaciones} radicados en la base).`,
    }).catch(() => {});
    return NextResponse.json({ ok: true, cumple: r.cumple });
  } catch (e) {
    await db.ejecucionProceso.update({ where: { id: ejecucion.id }, data: { fin: new Date(), ok: false, resumen: e instanceof Error ? e.message : String(e) } }).catch(() => {});
    return NextResponse.json({ error: "La medición no se pudo completar." }, { status: 500 });
  }
}
