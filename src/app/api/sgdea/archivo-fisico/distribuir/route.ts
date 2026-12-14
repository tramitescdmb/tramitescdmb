import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeGestionarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { moverLugares, ubicarExpedientes } from "@/lib/archivo-fisico";

export const runtime = "nodejs";

/** Distribuir arrastrando: pasa cajas a un estante o armario, o expedientes a una caja. Responde JSON para refrescar la pantalla sin recargarla. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, mensaje: "La sesión terminó: vuelva a entrar." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeGestionarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("distribuir el archivo físico", "archivo-fisico", session, req.headers);
    return NextResponse.json({ ok: false, mensaje: "Solo quien gestiona el archivo puede distribuirlo." }, { status: 403 });
  }
  const cuerpo = (await req.json().catch(() => null)) as { tipo?: string; ids?: unknown; destinoId?: unknown } | null;
  const ids = Array.isArray(cuerpo?.ids) ? cuerpo.ids.filter((x): x is string => typeof x === "string") : [];
  const destinoId = typeof cuerpo?.destinoId === "string" ? cuerpo.destinoId : "";
  if (!destinoId || ids.length === 0) return NextResponse.json({ ok: false, mensaje: "Elija qué mover y a dónde." }, { status: 400 });
  const { ip, userAgent } = datosPeticion(req.headers);
  const auditar = (detalle: string) =>
    registrarAuditoriaDoc({ entidad: "UbicacionArchivo", entidadId: destinoId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});
  try {
    if (cuerpo?.tipo === "cajas") {
      const r = await moverLugares(ids, destinoId);
      if (r.movidos.length) await auditar(`Pasó a ${r.destino}: ${r.movidos.join(", ")}`);
      const aviso = r.omitidos.length ? ` No se movió: ${r.omitidos.map((o) => `${o.nombre} (${o.motivo})`).join("; ")}.` : "";
      return NextResponse.json({ ok: r.movidos.length > 0, mensaje: r.movidos.length ? `${r.movidos.length === 1 ? r.movidos[0] : `${r.movidos.length} cajas`} ahora en ${r.destino}.${aviso}` : `No se movió nada.${aviso}` });
    }
    if (cuerpo?.tipo === "expedientes") {
      const r = await ubicarExpedientes(destinoId, ids);
      if (r.ubicados.length) await auditar(`Ubicó en ${r.lugar}: ${r.ubicados.join(", ")}`);
      const aviso = r.omitidos.length ? ` No se guardó: ${r.omitidos.map((o) => `${o.numero} (${o.motivo})`).join("; ")}.` : "";
      return NextResponse.json({ ok: r.ubicados.length > 0, mensaje: r.ubicados.length ? `${r.ubicados.length} expediente(s) guardados en ${r.lugar}.${aviso}` : `No se guardó ningún expediente.${aviso}` });
    }
    return NextResponse.json({ ok: false, mensaje: "Acción no reconocida." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : "No se pudo completar." }, { status: 400 });
  }
}
