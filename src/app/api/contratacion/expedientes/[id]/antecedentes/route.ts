import { NextRequest, NextResponse } from "next/server";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { puedeConsultarAlertas } from "@/lib/gecon-alertas-permiso";
import { leerCertificadosDelExpediente } from "@/lib/gecon-certificados-servidor";
import { vistaDeSolicitud } from "@/lib/gecon-solicitud";
import { obtenerSolicitud, paraPermisos } from "@/lib/gecon-solicitudes";
import { obtenerPermisosUsuario, puedeVerExpedienteContractual, veComoContratista, verificarSesion as getSession } from "@/lib/permisos";
import { documentoValido } from "@/lib/secop-contratista";

/** Qué dicen los certificados de antecedentes cargados en el expediente o en la solicitud. Solo lectura. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await params;
  const permisos = await obtenerPermisosUsuario(session.userId);
  const expediente = await db.expedienteContractual.findUnique({
    where: { id },
    select: { id: true, numero: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, eliminado: true, esSolicitud: true, contratista: { select: { identificacion: true } } },
  });
  const solicitud = expediente?.esSolicitud ? await obtenerSolicitud(id) : null;
  const ve =
    expediente &&
    !expediente.eliminado &&
    puedeConsultarAlertas(permisos) &&
    (expediente.esSolicitud
      ? Boolean(solicitud) && vistaDeSolicitud(permisos, paraPermisos(solicitud!)) === "COMPLETA"
      : puedeVerExpedienteContractual(permisos, expediente) && !veComoContratista(permisos, expediente));
  if (!ve) return NextResponse.json({ error: "No tiene permiso para ver los antecedentes de este expediente." }, { status: 403 });

  const documento = documentoValido((solicitud ? solicitud.oferenteDocumento : expediente.contratista?.identificacion) ?? "");
  if (!documento) return NextResponse.json({ error: "Falta la cédula o el NIT del oferente o contratista." }, { status: 409 });

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteContractual",
    entidadId: id,
    accion: "LEE",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `GECON: leyó los certificados de antecedentes de ${expediente.numero}`,
  });
  return NextResponse.json({ certificados: await leerCertificadosDelExpediente(id, documento) }, { headers: { "Cache-Control": "no-store" } });
}
