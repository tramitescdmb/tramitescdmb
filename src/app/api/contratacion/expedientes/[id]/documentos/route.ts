import { NextRequest, NextResponse } from "next/server";
import { completarPasoPorDocumento } from "@/lib/gecon-paso-por-documento";
import { pedirFirmasPrecontractuales } from "@/lib/gecon-firmas-precontractual";
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { etapaHabilitada, mensajeEtapaNoHabilitada } from "@/lib/contratacion-etiquetas";
import { obtenerPermisosUsuario, puedeSubirDocumentoContrato, puedeSubirEnCualquierEtapaContrato } from "@/lib/permisos";
import { agregarDocumentoContrato, ETAPAS_ORDEN } from "@/lib/contratacion";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";
import { datosPeticion } from "@/lib/auditoria-doc";
import { pedirFirmasDelCierre } from "@/lib/gecon-cierre-expediente-firmas";
import { MENSAJE_RUTA_AJENA, problemaArchivoSubido, rutaDeExpediente } from "@/lib/storage";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import { pedirFirmasDelMes, problemaRolDocumentoDelMes } from "@/lib/gecon-informe-mes-servidor";
import { esActaFinalDelMes } from "@/lib/gecon-informe-mes";
import { problemaQuienCargaRequisito, requisitoSoloSeValida } from "@/lib/gecon-quien-carga-servidor";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const expediente = await db.expedienteContractual.findUnique({
    where: { id },
    select: {
      id: true,
      contratistaId: true,
      dependenciaSolicitanteId: true,
      cerrado: true,
      etapaActual: true,
      modalidadSeleccion: true,
      causalContratacionDirecta: true,
      fechaInicio: true,
      fechaFinEstimada: true,
    },
  });
  if (!expediente) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const etapa = body.etapa as EtapaContratacion;
  if (!(ETAPAS_ORDEN as string[]).includes(etapa)) {
    return NextResponse.json({ error: "Etapa inválida." }, { status: 400 });
  }
  // CD-CPS: el acta del último mes (A-BS-FO126) es de Postcontractual pero se carga desde el informe de ese mes, con el
  // expediente aún en Contractual y con los permisos de esa etapa (decisión del 9-dic-2026).
  const requisitoCodigo = body.requisitoId
    ? (await db.requisitoDocumentoContratacion.findUnique({ where: { id: String(body.requisitoId) }, select: { codigoFormato: true } }))?.codigoFormato
    : null;
  const actaFinal =
    etapa === "POSTCONTRACTUAL" && expediente.etapaActual === "CONTRACTUAL" && esActaFinalDelMes(expediente, requisitoCodigo, body.periodoMes ? String(body.periodoMes) : null);
  if (!actaFinal && !puedeSubirEnCualquierEtapaContrato(permisos) && !etapaHabilitada(expediente.etapaActual, etapa)) {
    return NextResponse.json({ error: mensajeEtapaNoHabilitada(etapa) }, { status: 409 });
  }
  if (!puedeSubirDocumentoContrato(permisos, expediente, actaFinal ? "CONTRACTUAL" : etapa)) {
    return NextResponse.json({ error: "No tiene permiso para subir documentos en esta etapa de este expediente." }, { status: 403 });
  }
  // CD-CPS: cada documento del informe del mes lo carga quien tiene ese rol en el informe.
  const problemaRol = await problemaRolDocumentoDelMes(id, requisitoCodigo, body.periodoMes ? String(body.periodoMes) : null, permisos, session.userId);
  if (problemaRol) return NextResponse.json({ error: problemaRol }, { status: 403 });
  // CD-CPS, etapa precontractual: cada documento del A-BS-FO80 lo carga quien le corresponde (A-BS-PR29).
  const problemaQuien = await problemaQuienCargaRequisito(id, body.requisitoId ? String(body.requisitoId) : null, etapa, permisos);
  if (problemaQuien) return NextResponse.json({ error: problemaQuien }, { status: 403 });

  const nombre = String(body.nombre || "").trim();
  const storagePath = String(body.storagePath || "").trim();
  const mimeType = String(body.mimeType || "").trim();
  const tamanoBytes = Number(body.tamanoBytes) || 0;
  if (!nombre || !storagePath || !mimeType) {
    return NextResponse.json({ error: "Faltan datos del archivo subido." }, { status: 400 });
  }
  if (!rutaDeExpediente(storagePath, id)) {
    return NextResponse.json({ error: MENSAJE_RUTA_AJENA }, { status: 400 });
  }
  const problema = await problemaArchivoSubido(storagePath, await db.documentoContrato.count({ where: { storagePath } }));
  if (problema) return NextResponse.json({ error: problema }, { status: 409 });
  if (tamanoBytes > TAMANO_MAXIMO_CONTRATACION_BYTES) {
    return NextResponse.json({ error: mensajeArchivoDemasiadoGrandeContratacion(nombre) }, { status: 400 });
  }

  const { ip, userAgent } = datosPeticion(req.headers);

  try {
    const documento = await agregarDocumentoContrato({
      expedienteId: id,
      etapa,
      categoria: body.categoria ? String(body.categoria) : null,
      requisitoId: body.requisitoId ? String(body.requisitoId) : null,
      nombre,
      storagePath,
      mimeType,
      tamanoBytes,
      hashSha256: body.hashSha256 ? String(body.hashSha256) : null,
      subidoPorId: session.userId,
      // Lo que ya viene firmado, es externo o no lleva firma (CD-CPS precontractual) no se marca para firma.
      requiereFirma: Boolean(body.requiereFirma) && !(await requisitoSoloSeValida(id, body.requisitoId ? String(body.requisitoId) : null)),
      periodoMes: body.periodoMes ? String(body.periodoMes) : null,
      periodoEventualId: body.periodoEventualId ? String(body.periodoEventualId) : null,
      ip,
      userAgent,
      cualquierEtapa: actaFinal || puedeSubirEnCualquierEtapaContrato(permisos),
    });
    // CD-CPS: las firmas del FO132, FO116, el acta del mes (FO127, o FO126 en el último) y el documento equivalente las pide GECON solo.
    await pedirFirmasDelMes(documento.id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasDelMes falló:", e));
    // CD-CPS: las firmas de la evaluación del proveedor y del acta de cierre (Postcontractual) también las pide GECON solo.
    await pedirFirmasDelCierre(documento.id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasDelCierre falló:", e));
    // CD-CPS, Precontractual: lo que se firma en GECON (análisis del sector, estudios previos, idoneidad…) pide sus firmas
    // solo, en orden: Proyectó quien carga y firma quien corresponde (23-dic-2026).
    await pedirFirmasPrecontractuales(documento.id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasPrecontractuales falló:", e));
    // Si con esto queda listo el documento del paso actual (p. ej. el CDP), su responsable completa el paso (26-dic-2026).
    await completarPasoPorDocumento(documento.id, session.userId, ip).catch((e) => console.error("completarPasoPorDocumento falló:", e));
    await organizarTrasRegistro({ tipo: "contrato", id });
    return NextResponse.json({ id: documento.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo registrar el documento." }, { status: 400 });
  }
}
