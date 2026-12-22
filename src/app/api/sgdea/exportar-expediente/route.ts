import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo, puedeGestionarArchivo, puedeGestionarExpedienteDeDependencia, puedeVerNivelAccesoExpediente } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { armarPaquete, ErrorPaquete } from "@/lib/exportar-expediente";
import { nombreEnZip } from "@/lib/zip-nombres";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Descarga el paquete completo de un expediente (?id= o ?numero=): documentos, comunicaciones, referencias cruzadas, índice e informe de reglas. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const id = req.nextUrl.searchParams.get("id")?.trim();
  const numero = req.nextUrl.searchParams.get("numero")?.trim();
  if (!id && !numero) return NextResponse.json({ error: "Indique el expediente." }, { status: 400 });
  const exp = await db.expedienteDocumental.findFirst({
    where: id ? { id } : { numero: numero! },
    select: { id: true, numero: true, nivelAcceso: true, dependenciaId: true, origen: true },
  });
  if (!exp || exp.origen === "GECON") return NextResponse.json({ error: "No se encontró el expediente." }, { status: 404 });
  const { ip, userAgent } = datosPeticion(req.headers);
  const autorizado =
    puedeVerNivelAccesoExpediente(permisos, exp) && (puedeAdministrarArchivo(permisos) || puedeGestionarArchivo(permisos) || puedeGestionarExpedienteDeDependencia(permisos, exp.dependenciaId));
  if (!autorizado) {
    await registrarAccesoDenegadoAccion(`exportar el expediente ${exp.numero}`, "exportacion", session, req.headers);
    return NextResponse.json({ error: "No tiene permiso para exportar este expediente." }, { status: 403 });
  }
  try {
    const { zip, resumen, numero: num } = await armarPaquete(exp.id, session.nombre);
    await registrarAuditoriaDoc({
      entidad: "PaqueteExpediente",
      entidadId: exp.id,
      accion: "EXPORTA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: JSON.stringify({ numero: num, ...resumen }),
    }).catch(() => {});
    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${nombreEnZip(`Expediente ${num}`)}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof ErrorPaquete) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("Exportación de expediente:", e);
    return NextResponse.json({ error: "No se pudo armar el paquete." }, { status: 500 });
  }
}
