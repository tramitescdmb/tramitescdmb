import { NextRequest, NextResponse } from "next/server";
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { etapaHabilitada, mensajeEtapaNoHabilitada } from "@/lib/contratacion-etiquetas";
import { obtenerPermisosUsuario, puedeSubirDocumentoContrato, puedeSubirEnCualquierEtapaContrato } from "@/lib/permisos";
import { agregarDocumentoContrato, ETAPAS_ORDEN } from "@/lib/contratacion";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";
import { datosPeticion } from "@/lib/auditoria-doc";
import { MENSAJE_RUTA_AJENA, problemaArchivoSubido, rutaDeExpediente } from "@/lib/storage";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import { pedirFirmasDelMes } from "@/lib/gecon-informe-mes-servidor";
import { pedirFirmasDelCierre } from "@/lib/gecon-cierre-expediente-firmas";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const expediente = await db.expedienteContractual.findUnique({
    where: { id },
    select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, cerrado: true, etapaActual: true },
  });
  if (!expediente) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const etapa = body.etapa as EtapaContratacion;
  if (!(ETAPAS_ORDEN as string[]).includes(etapa)) {
    return NextResponse.json({ error: "Etapa inválida." }, { status: 400 });
  }
  if (!puedeSubirEnCualquierEtapaContrato(permisos) && !etapaHabilitada(expediente.etapaActual, etapa)) {
    return NextResponse.json({ error: mensajeEtapaNoHabilitada(etapa) }, { status: 409 });
  }
  if (!puedeSubirDocumentoContrato(permisos, expediente, etapa)) {
    return NextResponse.json({ error: "No tiene permiso para subir documentos en esta etapa de este expediente." }, { status: 403 });
  }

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
      requiereFirma: Boolean(body.requiereFirma),
      periodoMes: body.periodoMes ? String(body.periodoMes) : null,
      periodoEventualId: body.periodoEventualId ? String(body.periodoEventualId) : null,
      ip,
      userAgent,
      cualquierEtapa: puedeSubirEnCualquierEtapaContrato(permisos),
    });
    // CD-CPS: las firmas del FO132, FO116, FO127 y documento equivalente del mes las pide GECON solo.
    await pedirFirmasDelMes(documento.id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasDelMes falló:", e));
    // CD-CPS: las firmas de la evaluación del proveedor y del acta de cierre (Postcontractual) también las pide GECON solo.
    await pedirFirmasDelCierre(documento.id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasDelCierre falló:", e));
    await organizarTrasRegistro({ tipo: "contrato", id });
    return NextResponse.json({ id: documento.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo registrar el documento." }, { status: 400 });
  }
}
