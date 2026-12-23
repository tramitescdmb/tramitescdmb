import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { accesoDocumentoArchivo } from "@/lib/firmas-sgdea";
import { descargarDocumento } from "@/lib/storage";
import { estamparFirmaSgdea } from "@/lib/pdf-rotulado";
import { metadatosPdf } from "@/lib/metadatos-pdf";
import { formatearFechaHoraLarga } from "@/lib/fecha";
import { servirDerivado, huellaDerivado } from "@/lib/derivados";
import { cargoDelFirmante, nivelFirma } from "@/lib/jerarquia-firma";
import { navegadorLegible, textoSelloTiempo } from "@/lib/evidencia-firma";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { carpetaCopiaFirmada, esCopiaSinSello } from "@/lib/sello-copia-servidor";
import { basePublica } from "@/lib/base-publica";
import { valorCongelado } from "@/lib/identidad-al-firmar";

const USUARIO_SELLO = {
  nombre: true,
  cedulaONit: true,
  tipoIdentificacionFirma: true,
  denominacionEmpleo: true,
  denominacionComplemento: true,
  sexo: true,
  rolesContratacion: true,
  dependencia: { select: { nombre: true } },
} as const;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const acceso = await accesoDocumentoArchivo(permisos, session.userId, id);
  if (!acceso) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  if (!acceso.puedeVer) return NextResponse.json({ error: "No tiene acceso a este expediente." }, { status: 403 });
  const { doc } = acceso;
  if (doc.mimeType !== "application/pdf") {
    return NextResponse.json({ error: "El sello solo se puede estampar sobre documentos PDF." }, { status: 400 });
  }

  const [firmas, vistos] = await Promise.all([
    db.firma.findMany({
      where: { documentoArchivoId: id },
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
        usuario: { select: USUARIO_SELLO },
      },
    }),
    db.solicitudFirma.findMany({
      where: { documentoArchivoId: id, rol: "VISTO_BUENO", estado: "COMPLETADA" },
      orderBy: { completadoEn: "asc" },
      select: { completadoEn: true, cargoAlFirmar: true, dependenciaAlFirmar: true, actoAdministrativoAlFirmar: true, ip: true, userAgent: true, usuarioAsignado: { select: USUARIO_SELLO } },
    }),
  ]);

  const h = await headers();
  const base = await basePublica(h);
  const datos = {
    numeroExpediente: doc.expediente.numero,
    baseUrl: base,
    metadatos: metadatosPdf({ tipo: "A", id, baseUrl: base, documento: doc.nombre, referencia: doc.expediente.numero, hashArchivo: doc.hashSha256 }),
  };
  const aSello = (u: (typeof firmas)[number]["usuario"], cargoAlFirmar?: string | null, actoAdministrativo?: string | null, dependenciaAlFirmar?: string | null) => ({
    nombre: u.nombre,
    cedulaONit: u.cedulaONit,
    tipoIdentificacion: u.tipoIdentificacionFirma,
    denominacionEmpleo: u.denominacionEmpleo,
    denominacionComplemento: u.denominacionComplemento,
    sexo: u.sexo,
    dependencia: valorCongelado(dependenciaAlFirmar, () => u.dependencia?.nombre ?? null),
    cargo: cargoAlFirmar ?? cargoDelFirmante(u, "SGDEA"),
    actoAdministrativo: actoAdministrativo ?? null,
    nivel: nivelFirma(u),
  });
  const firmantes = [
    ...firmas.map((f) => ({
      ...aSello(f.usuario, f.cargoAlFirmar, f.actoAdministrativoAlFirmar, f.dependenciaAlFirmar),
      fechaHora: formatearFechaHoraLarga(f.fechaHora),
      hash: f.hashContenido,
      calidad: f.calidad,
      ip: f.ip,
      navegador: navegadorLegible(f.userAgent),
      selloTiempo: textoSelloTiempo({ en: f.selloTiempoEn, fuente: f.selloTiempoFuente, token: f.selloTiempoToken }),
    })),
    ...vistos.map((v) => ({
      ...aSello(v.usuarioAsignado, v.cargoAlFirmar, v.actoAdministrativoAlFirmar, v.dependenciaAlFirmar),
      fechaHora: v.completadoEn ? formatearFechaHoraLarga(v.completadoEn) : "",
      hash: "",
      calidad: "VISTO_BUENO",
      ip: v.ip,
      navegador: navegadorLegible(v.userAgent),
    })),
  ];

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "DocumentoArchivo",
    entidadId: id,
    accion: "LEE",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Abrió "${doc.nombre}" con sello de firmas (${doc.expediente.numero})`,
  }).catch((e) => console.error("registrarAuditoriaDoc (rotulado archivo) falló:", e));

  const slug = doc.nombre.replace(/[^A-Za-z0-9-]/g, "_").slice(0, 60);
  try {
    return await servirDerivado({
      carpeta: carpetaCopiaFirmada("A", id),
      conservar: esCopiaSinSello,
      huella: huellaDerivado(doc.storagePath, datos, firmantes),
      nombreArchivo: `${slug}-firmado.pdf`,
      contentType: "application/pdf",
      generar: async () => estamparFirmaSgdea(await descargarDocumento(doc.storagePath), datos, firmantes),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo generar el PDF con el sello de firma." }, { status: 500 });
  }
}
