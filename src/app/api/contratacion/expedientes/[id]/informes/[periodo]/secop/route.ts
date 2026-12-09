import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { obtenerPermisosUsuario, puedeVerExpedienteContractual, tieneSolicitudFirmaEnExpedienteContractual, verificarSesion as getSession } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { descargarDocumento } from "@/lib/storage";
import { formatearFechaHora } from "@/lib/fecha";
import { nombreEnZip } from "@/lib/contratacion-archivo";
import { estamparFirmaGecon } from "@/lib/pdf-rotulado";
import { SELECT_FIRMAS_DOCUMENTO_GECON, datosRotuloGecon, firmantesDocumentoGecon, supervisoresDelExpediente } from "@/lib/firmantes-gecon";
import { basePublica } from "@/lib/base-publica";
import { generarPdfUnico, type PiezaPdfUnico } from "@/lib/gecon-pdf-unico";
import { ErrorInforme, informeDelMes } from "@/lib/gecon-informe-mes-servidor";
import { PAQUETES_SECOP, type PaqueteSecop } from "@/lib/gecon-informe-mes";
import { etiquetaRangoPeriodo } from "@/lib/periodos-informe";

export const maxDuration = 120;

/**
 * GECON · Informe del mes (CD-CPS, PR C): los PDF que van a SECOP II, con los documentos del mes ya firmados (cada uno con
 * su rótulo de firma) y el folio. «Cuenta de cobro» (documento equivalente, informe de cumplimiento y planilla): la carga
 * el contratista al radicar la cuenta. «Aprobación del pago» (acta de recibo y pago parcial e informe de supervisión): la
 * adjunta la entidad al aprobarla. Las evidencias van solo en SECOP II.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const paquete = req.nextUrl.searchParams.get("paquete") as PaqueteSecop | null;
  if (!paquete || !(paquete in PAQUETES_SECOP)) return NextResponse.json({ error: "Indique el PDF: CUENTA o APROBACION." }, { status: 400 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  let i: Awaited<ReturnType<typeof informeDelMes>>;
  try {
    i = await informeDelMes(id, periodo, permisos, session.userId);
  } catch (err) {
    if (err instanceof ErrorInforme) return NextResponse.json({ error: err.message }, { status: err.estado });
    throw err;
  }
  const e = i.expediente;
  const tieneRol = Object.values(i.roles).some(Boolean);
  if (!tieneRol && !puedeVerExpedienteContractual(permisos, e) && !(await tieneSolicitudFirmaEnExpedienteContractual(session.userId, id))) {
    await registrarAccesoDenegadoAccion("descargar un PDF del informe del mes para SECOP II", id, session, req.headers);
    return NextResponse.json({ error: "No tiene acceso a este contrato." }, { status: 403 });
  }
  const def = PAQUETES_SECOP[paquete];
  const faltan = i.paquetes[paquete];
  if (faltan.length > 0) return NextResponse.json({ error: `Para el PDF «${def.nombre}» falta: ${faltan.join("; ")}.` }, { status: 409 });

  // En el último mes la aprobación del pago lleva el acta de recibo definitivo y pago final (FO126) en lugar del FO127.
  const codigos = i.codigosPaquete[paquete];
  const ids = codigos.map((c) => i.casillas.find((x) => x.codigo === c)?.documento?.id).filter((x): x is string => Boolean(x));
  const documentos = await db.documentoContrato.findMany({
    where: { id: { in: ids }, expedienteId: id },
    select: { id: true, nombre: true, mimeType: true, storagePath: true, hashSha256: true, createdAt: true, subidoPor: { select: { nombre: true } }, ...SELECT_FIRMAS_DOCUMENTO_GECON },
  });
  const base = await basePublica(req.headers);
  const supervisores = await supervisoresDelExpediente(id);
  const piezas: PiezaPdfUnico[] = [];
  for (const codigo of codigos) {
    const casilla = i.casillas.find((x) => x.codigo === codigo);
    const d = documentos.find((x) => x.id === casilla?.documento?.id);
    if (!d) continue;
    let bytes: Uint8Array | Buffer | null = null;
    try {
      bytes = await descargarDocumento(d.storagePath);
    } catch {
      bytes = null;
    }
    const firmantes = firmantesDocumentoGecon(d, supervisores);
    if (bytes && d.mimeType === "application/pdf" && firmantes.length > 0) {
      try {
        bytes = await estamparFirmaGecon(bytes, datosRotuloGecon({ id: d.id, nombre: d.nombre, hashSha256: d.hashSha256 }, e.numero, base), firmantes);
      } catch {
        // Si el rótulo falla va el original: la firma sigue verificable en el validador del SIC.
      }
    }
    piezas.push({
      etapa: "Contractual",
      titulo: casilla?.requisito?.nombre ?? d.nombre,
      detalle: [`Archivo: ${d.nombre}`, `cargado por ${d.subidoPor.nombre} el ${formatearFechaHora(d.createdAt)}`, firmantes.length ? `firmas: ${firmantes.map((f) => f.nombre).join(", ")}` : null]
        .filter(Boolean)
        .join(" · "),
      mimeType: d.mimeType,
      bytes,
    });
  }

  const referencia = e.codigoProceso ?? e.numero;
  const titulo = `${def.nombre} ${i.numeroCuenta} - ${referencia} - mes ${i.numero} (${etiquetaRangoPeriodo(i.periodo)})`;
  const resultado = await generarPdfUnico(
    {
      numero: e.numero,
      codigoProceso: e.codigoProceso,
      numeroContrato: null,
      objeto: e.objeto,
      dependencia: null,
      contratista: e.contratista?.nombreORazonSocial ?? null,
      generado: `Generado en el SIC el ${formatearFechaHora(new Date())} por ${session.nombre}`,
    },
    piezas,
    { portada: false, titulo }
  );

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteContractual",
    entidadId: id,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó el PDF «${def.nombre}» para SECOP II del mes ${i.numero} (${i.periodo.clave}): ${resultado.incluidos} documento(s), ${resultado.paginas} página(s)${
      resultado.omitidos.length ? `; sin unir: ${resultado.omitidos.map((o) => `${o.titulo} (${o.motivo})`).join("; ")}` : ""
    }`,
  });

  const nombre = nombreEnZip(`${titulo}.pdf`);
  return new NextResponse(Buffer.from(resultado.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
