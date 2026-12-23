import { NextRequest, NextResponse } from "next/server";
import { puedeVerComunicacion } from "@/lib/correspondencia-acceso";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { descargarDocumento } from "@/lib/storage";
import { estamparRotulo } from "@/lib/pdf-rotulado";
import { metadatosPdf } from "@/lib/metadatos-pdf";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { formatearFechaHoraLarga } from "@/lib/fecha";
import { servirDerivado, huellaDerivado } from "@/lib/derivados";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";
import { navegadorLegible, textoSelloTiempo } from "@/lib/evidencia-firma";
import { carpetaCopiaFirmada, esCopiaSinSello } from "@/lib/sello-copia-servidor";
import { basePublica } from "@/lib/base-publica";
import { valorCongelado } from "@/lib/identidad-al-firmar";

const ETIQUETA_TIPO: Record<string, string> = { RECIBIDA: "Recibida", ENVIADA: "Enviada", INTERNA: "Memorando" };

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) {
    return NextResponse.json({ error: "No tiene acceso a correspondencia." }, { status: 403 });
  }

  const doc = await db.comunicacionDocumento.findUnique({
    where: { id },
    select: {
      storagePath: true,
      hashSha256: true,
      nombre: true,
      mimeType: true,
      comunicacionId: true,
      comunicacion: {
        select: {
          radicado: true,
          tipo: true,
          fechaRadicacion: true,
          folios: true,
          dependenciaDestino: { select: { nombre: true } },
          dependenciaOrigen: { select: { nombre: true } },
          serie: { select: { codigo: true } },
          firmas: {
            orderBy: { fechaHora: "asc" },
            select: {
              fechaHora: true,
              hashContenido: true,
              cargoAlFirmar: true, dependenciaAlFirmar: true,
              actoAdministrativoAlFirmar: true,
              ip: true,
              userAgent: true,
              selloTiempoEn: true,
              selloTiempoFuente: true,
              selloTiempoToken: true,
              calidad: true,
              usuario: {
                select: {
                  nombre: true,
                  cedulaONit: true,
                  tipoIdentificacionFirma: true,
                  denominacionEmpleo: true,
                  denominacionComplemento: true,
                  sexo: true,
                  dependencia: { select: { nombre: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  if (!(await puedeVerComunicacion(permisos, session.userId, doc.comunicacionId))) {
    return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
  }
  if (doc.mimeType !== "application/pdf") {
    return NextResponse.json({ error: "El rótulo solo se puede estampar sobre documentos PDF." }, { status: 400 });
  }

  const c = doc.comunicacion;
  const h = await headers();
  const base = await basePublica(h);
  const dependencia = c.tipo === "RECIBIDA" ? c.dependenciaDestino?.nombre : c.dependenciaOrigen?.nombre;

  const datos = {
    radicado: c.radicado,
    tipoEtiqueta: ETIQUETA_TIPO[c.tipo] ?? c.tipo,
    fechaRadicacion: formatearFechaHoraLarga(c.fechaRadicacion),
    dependencia: dependencia ?? null,
    folios: c.folios,
    serieCodigo: c.serie?.codigo ?? null,
    baseUrl: base,
    metadatos: metadatosPdf({ tipo: "C", id, baseUrl: base, documento: doc.nombre, referencia: c.radicado, hashArchivo: doc.hashSha256 }),
  };
  const firmantes = c.firmas.map((f) => ({
    nombre: f.usuario.nombre,
    cedulaONit: f.usuario.cedulaONit,
    tipoIdentificacion: f.usuario.tipoIdentificacionFirma,
    denominacionEmpleo: f.usuario.denominacionEmpleo,
    denominacionComplemento: f.usuario.denominacionComplemento,
    sexo: f.usuario.sexo,
    dependencia: valorCongelado(f.dependenciaAlFirmar, () => f.usuario.dependencia?.nombre ?? null),
    fechaHora: formatearFechaHoraLarga(f.fechaHora),
    hash: f.hashContenido,
    cargo: f.cargoAlFirmar ?? cargoDelFirmante(f.usuario, "SGDEA"),
    actoAdministrativo: f.actoAdministrativoAlFirmar,
    calidad: f.calidad,
    ip: f.ip,
    navegador: navegadorLegible(f.userAgent),
    selloTiempo: textoSelloTiempo({ en: f.selloTiempoEn, fuente: f.selloTiempoFuente, token: f.selloTiempoToken }),
  }));

  const slug = c.radicado.replace(/[^A-Za-z0-9-]/g, "");
  let respuesta: Response;
  try {
    respuesta = await servirDerivado({
      carpeta: carpetaCopiaFirmada("C", id),
      conservar: esCopiaSinSello,
      huella: huellaDerivado(doc.storagePath, datos, firmantes),
      nombreArchivo: `${slug}-rotulado.pdf`,
      contentType: "application/pdf",
      descargar: true,
      generar: async () => estamparRotulo(await descargarDocumento(doc.storagePath), datos, firmantes),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo generar el PDF con rótulo." },
      { status: 500 },
    );
  }

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ComunicacionDocumento",
    entidadId: id,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó "${doc.nombre}" con rótulo de radicación (${c.radicado})`,
  }).catch((e) => console.error("registrarAuditoriaDoc (rotulado) falló:", e));

  return respuesta;
}
