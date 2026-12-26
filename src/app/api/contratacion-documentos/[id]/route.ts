import { redirigirAlmacen } from "@/lib/almacen";
import { SELECT_REQUISITO_FO80 } from "@/lib/gecon-vista-por-tarea";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeVerDocumentoContrato, veExpedienteSoloPorTarea, veComoContratista, tieneSolicitudFirmaEnExpedienteContractual, tieneFirmaOSolicitudEnDocumentoContrato } from "@/lib/permisos";
import { puedeVerDocumentoComoOferente } from "@/lib/gecon-propuesta";
import { registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { getSignedDownloadUrl } from "@/lib/storage";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const doc = await db.documentoContrato.findUnique({
    where: { id },
    select: {
      storagePath: true,
      nombre: true,
      etapa: true,
      subidoPorId: true,
      requisito: { select: SELECT_REQUISITO_FO80 },
      expediente: { select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, eliminado: true } },
    },
  });
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  const permitido =
    !doc.expediente.eliminado &&
    !(veComoContratista(permisos, doc.expediente) && doc.etapa === "PRECONTRACTUAL") &&
    (puedeVerDocumentoContrato(permisos, doc.expediente, doc.etapa, { subidoPorId: doc.subidoPorId, requisito: doc.requisito, usuarioId: session.userId }) ||
      // Quien ve solo por tarea no abre los demás documentos por tener una firma en el expediente: solo el que firma.
      (!veExpedienteSoloPorTarea(permisos, doc.expediente) && (await tieneSolicitudFirmaEnExpedienteContractual(session.userId, doc.expediente.id))) ||
      (await tieneFirmaOSolicitudEnDocumentoContrato(session.userId, id)));
  // El oferente invitado (CD-CPS) ve la invitación, su propuesta, sus documentos y sus constancias (E5).
  if (!permitido && (doc.expediente.eliminado || !(await puedeVerDocumentoComoOferente(session.userId, id)))) {
    await registrarAccesoDenegadoAccion("descargar un documento de contratación", id, session, req.headers);
    return NextResponse.json({ error: "No tiene acceso a este expediente." }, { status: 403 });
  }

  const url = await getSignedDownloadUrl(doc.storagePath);
  return redirigirAlmacen(url);
}
