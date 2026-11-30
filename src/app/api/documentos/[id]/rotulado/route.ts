import { NextRequest, NextResponse } from "next/server";
import { SELECT_CONTRATISTA_ENTIDAD, entidadFirmante } from "@/lib/entidad-firmante";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeVerExpedienteTramite } from "@/lib/permisos";
import { tieneFirmaOSolicitudEnDocumentoTramite } from "@/lib/tramites-firma";
import { accesoDesdeArchivoSgdea } from "@/lib/acceso-archivo-modulos";
import { descargarDocumento } from "@/lib/storage";
import { estamparFirmaTramite } from "@/lib/pdf-rotulado";
import { metadatosPdf } from "@/lib/metadatos-pdf";
import { registroDocumentoTramite } from "@/lib/registro-documento";
import { cargoDelFirmante, nivelFirma } from "@/lib/jerarquia-firma";
import { navegadorLegible, textoSelloTiempo } from "@/lib/evidencia-firma";
import { formatearFechaHoraLarga } from "@/lib/fecha";
import { servirDerivado, huellaDerivado } from "@/lib/derivados";
import { basePublica } from "@/lib/base-publica";
import { valorCongelado } from "@/lib/identidad-al-firmar";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const doc = await db.expedienteDocumento.findUnique({
    where: { id },
    select: {
      hashSha256: true,
      storagePath: true,
      nombre: true,
      mimeType: true,
      pasoNumero: true,
      requisito: { select: { nombre: true } },
      tipoDocumental: { select: { nombre: true } },
      expediente: {
        select: {
          id: true,
          numero: true,
          tramiteTipoId: true,
          tramiteTipo: { select: { nombre: true } },
          flujo: { select: { nombre: true, pasos: { select: { numero: true, titulo: true } } } },
        },
      },
      firmas: {
        orderBy: { fechaHora: "asc" },
        select: {
          fechaHora: true,
          hashContenido: true,
          calidad: true,
          cargoAlFirmar: true, dependenciaAlFirmar: true,
          actoAdministrativoAlFirmar: true,
          ip: true,
          userAgent: true,
          selloTiempoEn: true,
          selloTiempoFuente: true,
          selloTiempoToken: true,
          usuario: {
            select: {
              nombre: true,
              cedulaONit: true,
              tipoIdentificacionFirma: true,
              denominacionEmpleo: true,
              denominacionComplemento: true,
              sexo: true,
              rolesContratacion: true,
              dependencia: { select: { nombre: true } },
              contratista: { select: SELECT_CONTRATISTA_ENTIDAD },
            },
          },
        },
      },
      solicitudesFirma: {
        where: { rol: "VISTO_BUENO", estado: "COMPLETADA" },
        orderBy: { completadoEn: "asc" },
        select: {
          completadoEn: true,
          cargoAlFirmar: true, dependenciaAlFirmar: true,
          actoAdministrativoAlFirmar: true,
          ip: true,
          userAgent: true,
          usuarioAsignado: {
            select: {
              nombre: true,
              cedulaONit: true,
              tipoIdentificacionFirma: true,
              denominacionEmpleo: true,
              denominacionComplemento: true,
              sexo: true,
              rolesContratacion: true,
              dependencia: { select: { nombre: true } },
              contratista: { select: SELECT_CONTRATISTA_ENTIDAD },
            },
          },
        },
      },
    },
  });
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

  const permisos = await obtenerPermisosUsuario(session.userId);
  if (
    !puedeVerExpedienteTramite(permisos, doc.expediente) &&
    !(await tieneFirmaOSolicitudEnDocumentoTramite(session.userId, id)) &&
    !(await accesoDesdeArchivoSgdea({
      permisos,
      origen: "TRAMITES",
      origenId: doc.expediente.id,
      usuarioId: session.userId,
      documento: doc.nombre,
      headers: req.headers,
    }))
  ) {
    return NextResponse.json({ error: "Su rol de acceso no le permite ver este trámite." }, { status: 403 });
  }
  if (doc.mimeType !== "application/pdf") {
    return NextResponse.json({ error: "El sello solo se puede estampar sobre documentos PDF." }, { status: 400 });
  }

  const h = await headers();
  const base = await basePublica(h);

  const datos = {
    numeroExpediente: doc.expediente.numero,
    baseUrl: base,
    metadatos: metadatosPdf({ tipo: "T", id, baseUrl: base, documento: doc.nombre, referencia: doc.expediente.numero, hashArchivo: doc.hashSha256, registro: registroDocumentoTramite(doc) }),
  };
  const firmantes = [
    ...doc.firmas.map((f) => ({
      nombre: f.usuario.nombre,
      cedulaONit: f.usuario.cedulaONit,
      tipoIdentificacion: f.usuario.tipoIdentificacionFirma,
      denominacionEmpleo: f.usuario.denominacionEmpleo,
      denominacionComplemento: f.usuario.denominacionComplemento,
      sexo: f.usuario.sexo,
      dependencia: valorCongelado(f.dependenciaAlFirmar, () => f.usuario.dependencia?.nombre ?? null),
      fechaHora: formatearFechaHoraLarga(f.fechaHora),
      hash: f.hashContenido,
      calidad: f.calidad,
      cargo: f.cargoAlFirmar ?? cargoDelFirmante(f.usuario, "TRAMITES"),
      actoAdministrativo: f.actoAdministrativoAlFirmar,
      ip: f.ip,
      navegador: navegadorLegible(f.userAgent),
      selloTiempo: textoSelloTiempo({ en: f.selloTiempoEn, fuente: f.selloTiempoFuente, token: f.selloTiempoToken }),
      nivel: nivelFirma(f.usuario),
      entidad: entidadFirmante(f.usuario),
    })),
    ...doc.solicitudesFirma.map((s) => ({
      nombre: s.usuarioAsignado.nombre,
      cedulaONit: s.usuarioAsignado.cedulaONit,
      tipoIdentificacion: s.usuarioAsignado.tipoIdentificacionFirma,
      denominacionEmpleo: s.usuarioAsignado.denominacionEmpleo,
      denominacionComplemento: s.usuarioAsignado.denominacionComplemento,
      sexo: s.usuarioAsignado.sexo,
      dependencia: valorCongelado(s.dependenciaAlFirmar, () => s.usuarioAsignado.dependencia?.nombre ?? null),
      fechaHora: s.completadoEn ? formatearFechaHoraLarga(s.completadoEn) : "",
      hash: "",
      calidad: "VISTO_BUENO",
      cargo: s.cargoAlFirmar ?? cargoDelFirmante(s.usuarioAsignado, "TRAMITES"),
      entidad: entidadFirmante(s.usuarioAsignado),
      actoAdministrativo: s.actoAdministrativoAlFirmar,
      ip: s.ip,
      navegador: navegadorLegible(s.userAgent),
      nivel: nivelFirma(s.usuarioAsignado),
    })),
  ];

  const slug = doc.nombre.replace(/[^A-Za-z0-9-]/g, "_").slice(0, 60);
  try {
    return await servirDerivado({
      carpeta: `tramites/${id}`,
      huella: huellaDerivado(doc.storagePath, datos, firmantes),
      nombreArchivo: `${slug}-firmado.pdf`,
      contentType: "application/pdf",
      generar: async () => estamparFirmaTramite(await descargarDocumento(doc.storagePath), datos, firmantes),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo generar el PDF con el sello de firma." },
      { status: 500 },
    );
  }
}
