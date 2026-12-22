import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { db } from "@/lib/db";
import { firmantesAnteriores, puedeActuarSolicitud } from "@/lib/solicitudes-firma";
import { EsperaTurnoFirma } from "@/components/EsperaTurnoFirma";
import { FirmarSolicitudInline } from "@/components/FirmarSolicitudInline";
import { TituloSeccion } from "@/components/sgdea/ui";
import { rotuloCalidadFirma } from "@/lib/calidad-firma";
import { aplicaInformeDelMes, documentoDelMes } from "@/lib/gecon-informe-mes";

export default async function FirmarSolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");

  const solicitud = await db.solicitudFirma.findUnique({
    where: { id },
    select: {
      id: true,
      rol: true,
      calidad: true,
      orden: true,
      estado: true,
      usuarioAsignadoId: true,
      documentoContratoId: true,
      documentoContrato: {
        select: {
          id: true,
          nombre: true,
          mimeType: true,
          expedienteId: true,
          etapa: true,
          periodoMes: true,
          requisito: { select: { codigoFormato: true } },
          expediente: { select: { numero: true, esSolicitud: true, modalidadSeleccion: true, causalContratacionDirecta: true, contratista: { select: { usuarioId: true } } } },
          firmas: { select: { id: true } },
          solicitudesFirma: { where: { rol: "VISTO_BUENO", estado: "COMPLETADA" }, select: { id: true } },
        },
      },
    },
  });
  if (!solicitud || !solicitud.documentoContrato) notFound();
  if (solicitud.usuarioAsignadoId !== session.userId) redirect("/contratacion/buzon");
  if (solicitud.rol === "LECTURA") redirect(`/contratacion/expedientes/${solicitud.documentoContrato.expedienteId}`);

  const doc = solicitud.documentoContrato;
  // Lo que se firma desde una solicitud de prestación de servicios vuelve a la solicitud, no al buzón.
  // El oferente que firma su propuesta (E5) vuelve a su portal.
  const esPropuestaDelOferente =
    doc.etapa === "PRECONTRACTUAL" && doc.expediente.causalContratacionDirecta === "SERVICIOS_PROFESIONALES_APOYO" && doc.expediente.contratista?.usuarioId === session.userId;
  // Un documento del informe del mes (CD-CPS) vuelve a ese informe.
  const esDelInformeDelMes = Boolean(doc.periodoMes) && aplicaInformeDelMes(doc.expediente) && Boolean(documentoDelMes(doc.requisito?.codigoFormato));
  const volver = esPropuestaDelOferente
    ? { href: `/contratacion/propuesta/${doc.expedienteId}`, texto: "Volver a mi propuesta" }
    : esDelInformeDelMes
      ? { href: `/contratacion/expedientes/${doc.expedienteId}/informes/${doc.periodoMes}`, texto: "Volver al informe del mes" }
      : doc.expediente.esSolicitud
        ? { href: `/contratacion/prestacion-servicios/${doc.expedienteId}`, texto: "Volver a la solicitud" }
        : { href: "/contratacion/buzon", texto: "Volver al buzón" };
  const conSello = doc.mimeType === "application/pdf" && (doc.firmas.length > 0 || doc.solicitudesFirma.length > 0);
  const hermanas = await db.solicitudFirma.findMany({
    where: { documentoContratoId: solicitud.documentoContratoId! },
    select: { rol: true, orden: true, estado: true, recordadoEn: true, usuarioAsignado: { select: { nombre: true } } },
  });
  const puedeActuarYo = solicitud.estado === "PENDIENTE" && puedeActuarSolicitud(hermanas, solicitud);

  return (
    <section className="mx-auto max-w-4xl space-y-4">
      <Link href={volver.href} className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {volver.texto}
      </Link>

      <TituloSeccion icon={FileCheck2}>{solicitud.rol === "FIRMA" ? `Firmar documento${rotuloCalidadFirma(solicitud.calidad) ? ` · ${rotuloCalidadFirma(solicitud.calidad)}` : ""}` : "Dar visto bueno"}</TituloSeccion>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium text-stone-800">{doc.nombre}</p>
        <Link href={doc.expediente.esSolicitud || esPropuestaDelOferente ? volver.href : `/contratacion/expedientes/${doc.expedienteId}`} className="text-xs font-medium text-cdmb-700 hover:underline">
          {doc.expediente.esSolicitud ? "Solicitud" : "Expediente"} {doc.expediente.numero}
        </Link>
      </div>

      {solicitud.estado !== "PENDIENTE" ? (
        <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-6 text-center text-sm text-stone-400">
          Esta solicitud ya fue resuelta.
        </p>
      ) : !puedeActuarYo ? (
        <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/60 p-6 text-center text-sm text-amber-700">
          <p className="mb-2">Aún no es su turno: primero debe firmar quien tiene un turno anterior.</p>
          <EsperaTurnoFirma esperaA={firmantesAnteriores(hermanas, solicitud)} solicitudId={solicitud.id} />
        </div>
      ) : (
        <FirmarSolicitudInline
          rol={solicitud.rol === "FIRMA" ? "FIRMA" : "VISTO_BUENO"}
          endpointCompletar={`/api/contratacion/solicitudes-firma/${solicitud.id}/completar`}
          endpointRechazar={`/api/contratacion/solicitudes-firma/${solicitud.id}/rechazar`}
          documentoUrl={`/api/contratacion-documentos/${doc.id}${conSello ? "/rotulado" : ""}`}
          documentoNombre={doc.nombre}
          documentoMimeType={doc.mimeType}
          volverHref={volver.href}
        />
      )}
    </section>
  );
}
