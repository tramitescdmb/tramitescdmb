import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos } from "@/lib/memorandos";
import {
  cabeceraExpedienteMemorandos,
  leerClaveExpedienteMemorandos,
  whereArchivoMemorandos,
  whereDeExpediente,
  MAX_MEMORANDOS_ZIP,
} from "@/lib/memorandos-expedientes";
import { armarDocumentoMemorando, firmaPrincipalMemorando, SELECT_DOCUMENTO_MEMORANDO } from "@/lib/memorandos-documento";
import { memorandoAPdf, type CargarImagenMemorando } from "@/lib/memorando-pdf";
import { rutaImagenMemorando } from "@/lib/memorandos-imagenes";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { urlBasePlataforma } from "@/lib/avisos-correo";
import { descargarDocumento } from "@/lib/storage";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { formatearFechaHora } from "@/lib/fecha";
import { archivoEnZip, nombreEnZip } from "@/lib/zip-nombres";

function celdaCsv(v: string): string {
  return /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Imágenes del cuerpo: en el servidor se leen del almacenamiento en vez de pedirlas por la web. */
const cargarImagenDelAlmacen: CargarImagenMemorando = async (src) => {
  const nombre = src.split("/").pop() ?? "";
  const ruta = rutaImagenMemorando(nombre);
  if (!ruta) return null;
  return new Uint8Array(await descargarDocumento(ruta));
};

/**
 * Descarga un expediente de memorandos en un ZIP: una carpeta por memorando, con su PDF (el mismo que
 * se ve en la ficha) y sus anexos, y un índice CSV con fechas, firmantes y huellas SHA-256. Solo trae los
 * memorandos que la persona puede ver. Los expedientes grandes se descargan por partes (?parte=N).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ clave: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) return NextResponse.json({ error: "No tiene acceso al módulo de memorandos." }, { status: 403 });
  const { clave: claveTexto } = await params;
  const clave = leerClaveExpedienteMemorandos(claveTexto);
  if (!clave) return NextResponse.json({ error: "Expediente no válido." }, { status: 404 });
  const parte = Math.max(1, parseInt(req.nextUrl.searchParams.get("parte") ?? "1", 10) || 1);

  const where = { AND: [whereArchivoMemorandos(ctx), whereDeExpediente(clave)] };
  const [cabecera, total, memorandos] = await Promise.all([
    cabeceraExpedienteMemorandos(clave),
    db.comunicacion.count({ where }),
    db.comunicacion.findMany({
      where,
      orderBy: [{ fechaRadicacion: "asc" }, { id: "asc" }],
      skip: (parte - 1) * MAX_MEMORANDOS_ZIP,
      take: MAX_MEMORANDOS_ZIP,
      select: {
        ...SELECT_DOCUMENTO_MEMORANDO,
        estado: true,
        documentos: { orderBy: { createdAt: "asc" }, select: { nombre: true, storagePath: true, mimeType: true, hashSha256: true, createdAt: true } },
      },
    }),
  ]);
  if (memorandos.length === 0) return NextResponse.json({ error: "El expediente no tiene memorandos que usted pueda descargar." }, { status: 404 });

  const config = await getConfiguracionSitio();
  const base =
    urlBasePlataforma(("urlPlataforma" in config ? config.urlPlataforma : null) ?? null) ??
    `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("host") ?? ""}`;

  const zip = new JSZip();
  const indice = ["N.º;Tipo;Archivo en el ZIP;Número;Radicado;Fecha;Asunto;Firmado por;Código de firma;SHA-256"];
  const faltantes: string[] = [];
  const inicio = (parte - 1) * MAX_MEMORANDOS_ZIP;
  for (const [i, m] of memorandos.entries()) {
    const n = String(inicio + i + 1).padStart(3, "0");
    const datos = await armarDocumentoMemorando(m, base);
    const numero = datos.numero ?? m.radicado;
    const carpeta = nombreEnZip(`${n} - ${numero}`);
    const firma = firmaPrincipalMemorando(m.firmas, m.radicadoPorId);
    const fecha = formatearFechaHora(m.fechaRadicacion);
    const pdfRuta = `${carpeta}/${nombreEnZip(`Memorando ${numero}`)}.pdf`;
    try {
      zip.file(pdfRuta, await memorandoAPdf(datos, `Memorando ${numero}`, cargarImagenDelAlmacen));
      indice.push(
        [n, m.estado === "ANULADA" ? "Memorando (anulado)" : "Memorando", pdfRuta, numero, m.radicado, fecha, m.asunto, m.firmas.map((f) => f.usuario.nombre).join(", "), firma?.id ?? "", firma?.hashContenido ?? ""]
          .map(celdaCsv)
          .join(";")
      );
    } catch {
      faltantes.push(pdfRuta);
    }
    const usados = new Set<string>([pdfRuta.toLowerCase()]);
    for (const d of m.documentos) {
      let ruta = `${carpeta}/Anexos/${archivoEnZip(d)}`;
      for (let k = 2; usados.has(ruta.toLowerCase()); k++) ruta = `${carpeta}/Anexos/${archivoEnZip(d, k)}`;
      usados.add(ruta.toLowerCase());
      try {
        zip.file(ruta, await descargarDocumento(d.storagePath));
      } catch {
        faltantes.push(ruta);
        continue;
      }
      indice.push([n, "Anexo", ruta, numero, m.radicado, formatearFechaHora(d.createdAt), d.nombre, "", "", d.hashSha256 ?? ""].map(celdaCsv).join(";"));
    }
  }
  if (faltantes.length) indice.push("", "No se pudieron leer del almacenamiento:", ...faltantes.map(celdaCsv));
  zip.file("indice.csv", `﻿${indice.join("\r\n")}\r\n`);

  const contenido = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const partes = Math.ceil(total / MAX_MEMORANDOS_ZIP);
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteMemorandos",
    entidadId: claveTexto,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó ${memorandos.length} memorando(s) del expediente ${cabecera.codigo}${partes > 1 ? ` (parte ${parte} de ${partes})` : ""}`,
  });

  const nombre = nombreEnZip(`Expediente memorandos ${cabecera.codigo}${partes > 1 ? ` - parte ${parte} de ${partes}` : ""}.zip`);
  return new NextResponse(Buffer.from(contenido), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
