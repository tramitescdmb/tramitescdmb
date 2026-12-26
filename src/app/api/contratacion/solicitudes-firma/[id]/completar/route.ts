import { NextRequest, NextResponse } from "next/server";
import { completarPasoPorDocumento } from "@/lib/gecon-paso-por-documento";
import { verificarSesion as getSession } from "@/lib/permisos";
import { completarSolicitudFirma } from "@/lib/solicitudes-firma";
import { db } from "@/lib/db";
import { datosPeticion } from "@/lib/auditoria-doc";
import { esFirmaDePropuestaPropia, esProyectoPropioEnSolicitud } from "@/lib/gecon-propuesta-firma";
import { trasFirmarDocumentoDelMes } from "@/lib/gecon-informe-mes-servidor";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const solicitud = await db.solicitudFirma.findUnique({
    where: { id },
    select: { documentoContratoId: true, documentoContrato: { select: { etapa: true } }, usuarioAsignado: { select: { rolesContratacion: true } } },
  });
  // Excepciones: en CD-CPS el oferente firma su propia propuesta (especificación, paso 14), y la Unidad Gestora contratista
  // firma como Proyectó lo que cargó en Precontractual (RT y FO86 en la solicitud; lo que proyecta el Profesional líder).
  if (
    solicitud?.documentoContrato?.etapa === "PRECONTRACTUAL" &&
    solicitud.usuarioAsignado.rolesContratacion.includes("CONTRATISTA") &&
    !(await esFirmaDePropuestaPropia(solicitud.documentoContratoId, session.userId)) &&
    !(await esProyectoPropioEnSolicitud(id, session.userId))
  ) {
    return NextResponse.json({ error: "El contratista no firma ni da visto bueno a documentos de la etapa Precontractual: solo puede consultarlos." }, { status: 403 });
  }

  const { ip, userAgent } = datosPeticion(req.headers);
  try {
    await completarSolicitudFirma(id, session.userId, ip, userAgent);
    // Informe del mes (CD-CPS): con la última firma del acta y del documento equivalente, el pago queda aprobado.
    if (solicitud?.documentoContratoId) {
      await trasFirmarDocumentoDelMes(solicitud.documentoContratoId).catch((e) => console.error("trasFirmarDocumentoDelMes falló:", e));
      // Con la última firma (p. ej. el certificado del PAA), su responsable completa el paso del flujo (26-dic-2026).
      await completarPasoPorDocumento(solicitud.documentoContratoId, session.userId, ip).catch((e) => console.error("completarPasoPorDocumento falló:", e));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo completar la solicitud." }, { status: 400 });
  }
}
