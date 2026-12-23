import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { redirigirAlmacen } from "@/lib/almacen";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { getSignedDownloadUrl } from "@/lib/storage";
import { obtenerSolicitud, paraPermisos, quitarDocumentoSolicitud } from "@/lib/gecon-solicitudes";
import { ranuraDeDocumento, ranuraVisibleEnParcial, ranuraVisibleParaOferente, vistaDeSolicitud } from "@/lib/gecon-solicitud";

/** Abre un documento de la solicitud. Talento Humano y Banco de Proyectos solo ven el RT, lo que ellos cargan y (Talento Humano) el FO86. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const [solicitud, doc] = await Promise.all([
    obtenerSolicitud(id),
    db.documentoContrato.findFirst({
      where: { id: docId, expedienteId: id },
      select: { storagePath: true, subidoPorId: true, categoria: true, requisito: { select: { codigoFormato: true, nombre: true } } },
    }),
  ]);
  if (!solicitud || !doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  const vista = vistaDeSolicitud(permisos, paraPermisos(solicitud));
  const ranura = ranuraDeDocumento(doc);
  const permitido =
    vista === "COMPLETA" ||
    doc.subidoPorId === session.userId ||
    (vista === "PARCIAL" && Boolean(ranura && ranuraVisibleEnParcial(permisos, ranura))) ||
    // El oferente invitado abre lo de sus propias casillas, también lo que cargó por él la Unidad Gestora.
    (vista === "OFERENTE" && Boolean(ranura && ranuraVisibleParaOferente(ranura)));
  if (!permitido) {
    await registrarAccesoDenegadoAccion("abrir un documento de una solicitud de contrato", docId, session, req.headers);
    return NextResponse.json({ error: "No tiene acceso a este documento." }, { status: 403 });
  }
  return redirigirAlmacen(await getSignedDownloadUrl(doc.storagePath));
}

/** Quien cargó un documento lo quita, mientras no tenga firmas y la solicitud no esté radicada. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  try {
    await quitarDocumentoSolicitud(id, docId, permisos, session.userId, datosPeticion(req.headers));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo quitar el documento." }, { status: 400 });
  }
}
