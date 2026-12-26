import { NextRequest, NextResponse } from "next/server";
import { SELECT_REQUISITO_FO80 } from "@/lib/gecon-vista-por-tarea";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeVerExpedienteContractual, puedeVerDocumentoContrato } from "@/lib/permisos";
import { registrarAccesoDenegadoAccion, registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { descargarDocumento } from "@/lib/storage";
import { ETAPAS_ORDEN, ETIQUETA_ETAPA } from "@/lib/contratacion-etiquetas";
import { formatearFechaHora } from "@/lib/fecha";
import { nombreEnZip } from "@/lib/contratacion-archivo";
import { estamparFirmaGecon } from "@/lib/pdf-rotulado";
import { SELECT_FIRMAS_DOCUMENTO_GECON, datosRotuloGecon, firmantesDocumentoGecon, supervisoresDelExpediente } from "@/lib/firmantes-gecon";
import { basePublica } from "@/lib/base-publica";
import { generarPdfUnico, ordenarParaPdfUnico, type PiezaPdfUnico } from "@/lib/gecon-pdf-unico";
import { esCausalCps, ordenarComoFo80 } from "@/lib/gecon-orden-fo80";

// Puede tardar con expedientes grandes: cada documento firmado se estampa antes de unirlo.
export const maxDuration = 300;

/**
 * PDF único del expediente contractual (S14): todos los documentos que el usuario puede ver, en el orden del
 * checklist, con portada, índice y folio; los firmados, con su rótulo de firma. Para cargarlo en SECOP II o archivarlo.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const exp = await db.expedienteContractual.findUnique({
    where: { id },
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      codigoProceso: true,
      objeto: true,
      contratistaId: true,
      dependenciaSolicitanteId: true,
      etapaActual: true,
      eliminado: true,
      esSolicitud: true,
      modalidadSeleccion: true,
      causalContratacionDirecta: true,
      dependenciaSolicitante: { select: { nombre: true } },
      contratista: { select: { nombreORazonSocial: true } },
      documentos: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          nombre: true,
          etapa: true,
          mimeType: true,
          storagePath: true,
          hashSha256: true,
          createdAt: true,
          requisitoId: true,
          estadoValidacion: true,
          requisito: { select: SELECT_REQUISITO_FO80 },
          subidoPorId: true,
          subidoPor: { select: { nombre: true } },
          ...SELECT_FIRMAS_DOCUMENTO_GECON,
        },
      },
    },
  });
  if (!exp || exp.eliminado || exp.esSolicitud) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
  if (!puedeVerExpedienteContractual(permisos, exp)) {
    await registrarAccesoDenegadoAccion("descargar el PDF único del expediente contractual", id, session, req.headers);
    return NextResponse.json({ error: "No tiene acceso a este expediente." }, { status: 403 });
  }

  // El orden del checklist: obligatorios primero y luego por su orden en el catálogo (como en la página del expediente);
  // en CD-CPS, la numeración del A-BS-FO80.
  const requisitos = await db.requisitoDocumentoContratacion.findMany({
    where: { OR: [{ modalidadSeleccion: null }, { modalidadSeleccion: exp.modalidadSeleccion }] },
    orderBy: [{ obligatorio: "desc" }, { orden: "asc" }],
    select: { id: true, nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true },
  });
  const enOrden = esCausalCps(exp.causalContratacionDirecta) ? ordenarComoFo80(requisitos) : requisitos;
  const ordenRequisitos = new Map(enOrden.map((r, i) => [r.id, i]));
  const visibles = exp.documentos.filter((d) =>
    puedeVerDocumentoContrato(permisos, exp, d.etapa, { subidoPorId: d.subidoPorId, requisito: d.requisito, usuarioId: session.userId })
  );
  const ordenados = ordenarParaPdfUnico(visibles, ETAPAS_ORDEN, ordenRequisitos);
  if (ordenados.length === 0) return NextResponse.json({ error: "El expediente no tiene documentos que usted pueda descargar." }, { status: 404 });

  const base = await basePublica(req.headers);
  const supervisores = await supervisoresDelExpediente(exp.id);
  const piezas: PiezaPdfUnico[] = [];
  for (const d of ordenados) {
    let bytes: Uint8Array | Buffer | null = null;
    try {
      bytes = await descargarDocumento(d.storagePath);
    } catch {
      bytes = null;
    }
    const firmantes = firmantesDocumentoGecon(d, supervisores);
    // Los PDF firmados o con visto bueno van con su rótulo, como al verlos en el SIC.
    if (bytes && d.mimeType === "application/pdf" && firmantes.length > 0) {
      try {
        bytes = await estamparFirmaGecon(bytes, datosRotuloGecon({ id: d.id, nombre: d.nombre, hashSha256: d.hashSha256 }, exp.numero, base), firmantes);
      } catch {
        // Si el rótulo falla se une el original: la firma sigue verificable en el validador.
      }
    }
    piezas.push({
      etapa: ETIQUETA_ETAPA[d.etapa],
      titulo: d.requisito?.nombre ?? d.nombre,
      detalle: [`Archivo: ${d.nombre}`, `cargado por ${d.subidoPor.nombre} el ${formatearFechaHora(d.createdAt)}`, firmantes.length ? `firmas: ${firmantes.map((f) => f.nombre).join(", ")}` : null]
        .filter(Boolean)
        .join(" · "),
      mimeType: d.mimeType,
      bytes,
    });
  }

  const resultado = await generarPdfUnico(
    {
      numero: exp.numero,
      codigoProceso: exp.codigoProceso,
      numeroContrato: exp.numeroContrato,
      objeto: exp.objeto,
      dependencia: exp.dependenciaSolicitante?.nombre ?? null,
      contratista: exp.contratista?.nombreORazonSocial ?? null,
      generado: `Generado en el SIC el ${formatearFechaHora(new Date())} por ${session.nombre}`,
    },
    piezas
  );

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteContractual",
    entidadId: id,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó el PDF único del expediente ${exp.numero}: ${resultado.incluidos} documento(s), ${resultado.paginas} página(s)${
      resultado.omitidos.length ? `; sin unir: ${resultado.omitidos.map((o) => `${o.titulo} (${o.motivo})`).join("; ")}` : ""
    }`,
  });

  const nombre = nombreEnZip(`${exp.numero}${exp.numeroContrato ? ` - Contrato ${exp.numeroContrato}` : ""} - PDF unico.pdf`);
  return new NextResponse(Buffer.from(resultado.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
