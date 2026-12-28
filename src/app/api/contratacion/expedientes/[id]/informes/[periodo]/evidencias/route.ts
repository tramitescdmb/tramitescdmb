import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { obtenerPermisosUsuario, puedeVerExpedienteContractual, tieneSolicitudFirmaEnExpedienteContractual, verificarSesion as getSession } from "@/lib/permisos";
import { registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { ErrorInforme, subdirectorDelContrato } from "@/lib/gecon-informe-mes-servidor";
import { firmarSubidaEvidencia, marcarSinActividad, quitarEvidencia, registrarEvidencia, zipEvidencias } from "@/lib/gecon-obligaciones-servidor";
import { descargarDocumento } from "@/lib/storage";

// GECON · Evidencias del informe del mes por obligación (CD-CPS, decisión del 28-dic-2026).
// POST: el contratista pide permiso de subida (FIRMAR), registra la evidencia subida (REGISTRAR), marca una obligación «sin
// actividad» con su nota (SIN_ACTIVIDAD) o quita una evidencia (QUITAR). GET: el ZIP del mes para SECOP II, o un archivo
// (?archivo=<id>) para revisarlo; los ve quien puede ver el informe del mes.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.accion !== "string") return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    switch (body.accion) {
      case "FIRMAR":
        return NextResponse.json(await firmarSubidaEvidencia(id, periodo, typeof body.fileName === "string" ? body.fileName : "", session.userId));
      case "REGISTRAR":
        await registrarEvidencia(id, periodo, { obligacionId: body.obligacionId, path: body.path, nombre: body.nombre }, session.userId);
        break;
      case "SIN_ACTIVIDAD":
        await marcarSinActividad(id, periodo, { obligacionId: body.obligacionId, nota: body.nota }, session.userId);
        break;
      case "QUITAR":
        await quitarEvidencia(id, periodo, body.evidenciaId, session.userId);
        break;
      default:
        return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorInforme) return NextResponse.json({ error: err.message }, { status: err.estado });
    console.error("Evidencias del mes:", err);
    return NextResponse.json({ error: "No se pudo completar la acción." }, { status: 500 });
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const exp = await db.expedienteContractual.findUnique({ where: { id }, select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, eliminado: true } });
  if (!exp || exp.eliminado) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
  if (
    !puedeVerExpedienteContractual(permisos, exp) &&
    !(await tieneSolicitudFirmaEnExpedienteContractual(session.userId, id)) &&
    (await subdirectorDelContrato(exp)) !== session.userId
  ) {
    await registrarAccesoDenegadoAccion("descargar las evidencias del informe del mes", id, session, await headers());
    return NextResponse.json({ error: "No tiene acceso a este contrato." }, { status: 403 });
  }
  try {
    const archivoId = req.nextUrl.searchParams.get("archivo");
    if (archivoId) {
      const ev = await db.evidenciaInformeMes.findFirst({ where: { id: archivoId, expedienteId: id, periodo }, select: { storagePath: true, nombre: true, mimeType: true } });
      if (!ev?.storagePath) return NextResponse.json({ error: "Esa evidencia ya no está." }, { status: 404 });
      const contenido = await descargarDocumento(ev.storagePath);
      return new NextResponse(new Uint8Array(contenido), {
        headers: {
          "Content-Type": ev.mimeType ?? "application/octet-stream",
          "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(ev.nombre ?? "evidencia")}`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    const { contenido, nombre } = await zipEvidencias(id, periodo);
    return new NextResponse(new Uint8Array(contenido), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof ErrorInforme) return NextResponse.json({ error: err.message }, { status: err.estado });
    console.error("ZIP de evidencias:", err);
    return NextResponse.json({ error: "No se pudo armar el ZIP de evidencias." }, { status: 500 });
  }
}
