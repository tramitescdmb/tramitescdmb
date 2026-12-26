import { NextRequest, NextResponse } from "next/server";
import { SELECT_REQUISITO_FO80 } from "@/lib/gecon-vista-por-tarea";
import JSZip from "jszip";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeVerExpedienteContractual, puedeVerDocumentoContrato } from "@/lib/permisos";
import { registrarAccesoDenegadoAccion, registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { descargarDocumento } from "@/lib/storage";
import { ETAPAS_ORDEN, ETIQUETA_ETAPA } from "@/lib/contratacion-etiquetas";
import { formatearFechaHora } from "@/lib/fecha";
import { archivoEnZip, nombreEnZip } from "@/lib/contratacion-archivo";

function celdaCsv(v: string): string {
  return /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * Descarga en un ZIP los documentos de un expediente contractual del archivo de GECON, ordenados
 * por etapa, con un índice (CSV) que trae nombre, fecha, quién lo cargó, firmas y huella SHA-256.
 * Solo incluye los documentos que el usuario puede ver.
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
      contratistaId: true,
      dependenciaSolicitanteId: true,
      etapaActual: true,
      eliminado: true,
      documentos: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          nombre: true,
          etapa: true,
          storagePath: true,
          mimeType: true,
          hashSha256: true,
          createdAt: true,
          subidoPorId: true,
          requisito: { select: SELECT_REQUISITO_FO80 },
          subidoPor: { select: { nombre: true } },
          firmas: { select: { usuario: { select: { nombre: true } } } },
        },
      },
    },
  });
  if (!exp || exp.eliminado) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
  if (!puedeVerExpedienteContractual(permisos, exp)) {
    await registrarAccesoDenegadoAccion("descargar el expediente contractual completo", id, session, req.headers);
    return NextResponse.json({ error: "No tiene acceso a este expediente." }, { status: 403 });
  }

  const visibles = exp.documentos.filter((d) =>
    puedeVerDocumentoContrato(permisos, exp, d.etapa, { subidoPorId: d.subidoPorId, requisito: d.requisito, usuarioId: session.userId })
  );
  if (visibles.length === 0) return NextResponse.json({ error: "El expediente no tiene documentos que usted pueda descargar." }, { status: 404 });

  const zip = new JSZip();
  const usados = new Set<string>();
  const indice = ["Etapa;Archivo en el ZIP;Documento;Cargado;Cargado por;Firmado por;SHA-256"];
  const faltantes: string[] = [];
  for (const etapa of ETAPAS_ORDEN) {
    const carpeta = `${ETAPAS_ORDEN.indexOf(etapa) + 1}. ${ETIQUETA_ETAPA[etapa]}`;
    for (const d of visibles.filter((x) => x.etapa === etapa)) {
      let ruta = `${carpeta}/${archivoEnZip(d)}`;
      for (let n = 2; usados.has(ruta.toLowerCase()); n++) ruta = `${carpeta}/${archivoEnZip(d, n)}`;
      usados.add(ruta.toLowerCase());
      try {
        zip.file(ruta, await descargarDocumento(d.storagePath));
      } catch {
        faltantes.push(ruta);
        continue;
      }
      indice.push(
        [ETIQUETA_ETAPA[etapa], ruta, d.nombre, formatearFechaHora(d.createdAt), d.subidoPor.nombre, d.firmas.map((f) => f.usuario.nombre).join(", "), d.hashSha256 ?? ""]
          .map(celdaCsv)
          .join(";")
      );
    }
  }
  if (faltantes.length) indice.push("", "No se pudieron leer del almacenamiento:", ...faltantes.map(celdaCsv));
  zip.file("indice.csv", `﻿${indice.join("\r\n")}\r\n`);

  const contenido = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteContractual",
    entidadId: id,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó ${visibles.length - faltantes.length} documento(s) del expediente ${exp.numero} desde el archivo de GECON`,
  });

  const nombre = nombreEnZip(`${exp.numero}${exp.numeroContrato ? ` - Contrato ${exp.numeroContrato}` : ""}.zip`);
  return new NextResponse(Buffer.from(contenido), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
