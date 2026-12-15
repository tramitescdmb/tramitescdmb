import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { agregarClasificacionAdicional, quitarClasificacionAdicional } from "@/lib/clasificaciones-adicionales";
import { registrarAuditoriaDoc, datosPeticion, registrarErrorEjecucion, registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";

/** Agrega o quita una clasificación adicional (referencia a otra subserie, sin copiar el documento). MoReq 1.33. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const volver = new URL(`/correspondencia/${id}`, req.url);
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("modificar las clasificaciones adicionales", id, session, req.headers);
    volver.searchParams.set("error", "No tiene permiso para modificar la clasificación de una comunicación.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  const form = await req.formData();
  const accion = String(form.get("accion") ?? "");
  try {
    const r =
      accion === "quitar"
        ? await quitarClasificacionAdicional(id, String(form.get("clasificacionId") ?? ""))
        : await agregarClasificacionAdicional(id, String(form.get("subserieId") ?? ""), String(form.get("motivo") ?? ""), session.userId);
    const { ip, userAgent } = datosPeticion(req.headers);
    await registrarAuditoriaDoc({
      entidad: "Comunicacion",
      entidadId: id,
      accion: "CLASIFICA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `${accion === "quitar" ? "Quitó" : "Agregó"} la clasificación adicional «${r.subserie}» en ${r.radicado}`,
    });
    volver.searchParams.set("ok", accion === "quitar" ? "Clasificación adicional retirada." : "Clasificación adicional agregada.");
  } catch (err) {
    await registrarErrorEjecucion("Comunicacion", id, "clasificación adicional", session.userId, req.headers, err);
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo modificar la clasificación adicional.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
