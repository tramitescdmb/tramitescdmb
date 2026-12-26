import { NextRequest, NextResponse } from "next/server";
import { completarPasoPorDocumento } from "@/lib/gecon-paso-por-documento";
import { pedirFirmasPrecontractuales } from "@/lib/gecon-firmas-precontractual";
import { db } from "@/lib/db";
import type { EtapaContratacion } from "@/generated/prisma/client";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeEditarSinTrazaDocumentoContrato, puedeEditarConTrazaDocumentoContrato, puedeSubirEnCualquierEtapaContrato } from "@/lib/permisos";
import { etapaHabilitada, mensajeEtapaNoHabilitada } from "@/lib/contratacion-etiquetas";
import {
  editarDocumentoContratoSinTraza,
  editarDocumentoContratoConTraza,
  eliminarDocumentoContratoSinTraza,
  eliminarDocumentoContratoConTraza,
  ETAPAS_ORDEN,
} from "@/lib/contratacion";
import { MENSAJE_RUTA_AJENA, deleteDocumento, problemaArchivoSubido, rutaDeExpediente } from "@/lib/storage";
import { datosPeticion } from "@/lib/auditoria-doc";
import { MENSAJE_EXPEDIENTE_CERRADO } from "@/lib/archivo-central";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import { pedirFirmasDelMes, puedeCambiarDocumentoDelMes } from "@/lib/gecon-informe-mes-servidor";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const doc = await db.documentoContrato.findUnique({
    where: { id },
    select: { expedienteId: true, etapa: true, requisitoId: true, expediente: { select: { cerrado: true, etapaActual: true } } },
  });
  if (!doc) return NextResponse.json({ error: "El documento no existe." }, { status: 404 });
  if (doc.expediente.cerrado) return NextResponse.json({ error: MENSAJE_EXPEDIENTE_CERRADO }, { status: 409 });

  const sinTraza = puedeEditarSinTrazaDocumentoContrato(permisos, { id: doc.expedienteId });
  // CD-CPS: quien carga un documento del mes lo reemplaza mientras el informe lo permita (queda en la bitácora).
  const delMes = !sinTraza && (await puedeCambiarDocumentoDelMes(id, permisos, session.userId));
  const conTraza = !sinTraza && (delMes || puedeEditarConTrazaDocumentoContrato(permisos, { id: doc.expedienteId }, doc.etapa));
  if (!sinTraza && !conTraza) {
    return NextResponse.json({ error: "No tiene permiso para editar este documento." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const etapa = body.etapa && (ETAPAS_ORDEN as string[]).includes(body.etapa) && body.etapa !== doc.etapa ? (body.etapa as EtapaContratacion) : undefined;
  if (etapa) {
    // Un documento del catálogo pertenece a la etapa de su requisito; uno libre solo pasa a una etapa ya habilitada
    // y en la que quien edita también tenga permiso.
    if (doc.requisitoId) return NextResponse.json({ error: "Un documento del catálogo no cambia de etapa: cárguelo en la etapa que corresponde." }, { status: 400 });
    if (!puedeSubirEnCualquierEtapaContrato(permisos) && !etapaHabilitada(doc.expediente.etapaActual, etapa)) {
      return NextResponse.json({ error: mensajeEtapaNoHabilitada(etapa) }, { status: 409 });
    }
    if (!sinTraza && (delMes || !puedeEditarConTrazaDocumentoContrato(permisos, { id: doc.expedienteId }, etapa))) {
      return NextResponse.json({ error: "No tiene permiso para mover el documento a esa etapa." }, { status: 403 });
    }
  }
  const archivo =
    body.archivo && typeof body.archivo.storagePath === "string" && typeof body.archivo.mimeType === "string" && Number.isFinite(body.archivo.tamanoBytes)
      ? {
          storagePath: body.archivo.storagePath as string,
          mimeType: body.archivo.mimeType as string,
          tamanoBytes: Number(body.archivo.tamanoBytes),
          hashSha256: typeof body.archivo.hashSha256 === "string" ? body.archivo.hashSha256 : null,
        }
      : undefined;
  if (archivo && !rutaDeExpediente(archivo.storagePath, doc.expedienteId)) {
    return NextResponse.json({ error: MENSAJE_RUTA_AJENA }, { status: 400 });
  }
  if (archivo) {
    const problema = await problemaArchivoSubido(archivo.storagePath, await db.documentoContrato.count({ where: { storagePath: archivo.storagePath } }));
    if (problema) return NextResponse.json({ error: problema }, { status: 409 });
  }
  const datos = {
    nombre: typeof body.nombre === "string" ? body.nombre : undefined,
    categoria: "categoria" in body ? (body.categoria ? String(body.categoria) : null) : undefined,
    etapa,
    requiereFirma: "requiereFirma" in body ? Boolean(body.requiereFirma) : undefined,
    archivo,
  };

  try {
    const { storagePathAnterior } = sinTraza
      ? await editarDocumentoContratoSinTraza(id, datos)
      : await editarDocumentoContratoConTraza(id, datos, session.userId, datosPeticion(req.headers));
    if (archivo && storagePathAnterior) {
      await deleteDocumento(storagePathAnterior).catch(() => {});
    }
    // Reemplazar el archivo anula las firmas: en un documento del mes (CD-CPS) GECON las vuelve a pedir.
    if (archivo) {
      const { ip, userAgent } = datosPeticion(req.headers);
      await pedirFirmasDelMes(id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasDelMes falló:", e));
      await pedirFirmasPrecontractuales(id, session.userId, ip, userAgent).catch((e) => console.error("pedirFirmasPrecontractuales falló:", e));
      await completarPasoPorDocumento(id, session.userId, ip).catch((e) => console.error("completarPasoPorDocumento falló:", e));
    }
    await organizarTrasRegistro({ tipo: "contrato", id: doc.expedienteId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo editar el documento." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const doc = await db.documentoContrato.findUnique({ where: { id }, select: { expedienteId: true, etapa: true, expediente: { select: { cerrado: true } } } });
  if (!doc) return NextResponse.json({ error: "El documento no existe." }, { status: 404 });
  if (doc.expediente.cerrado) return NextResponse.json({ error: MENSAJE_EXPEDIENTE_CERRADO }, { status: 409 });

  const sinTraza = puedeEditarSinTrazaDocumentoContrato(permisos, { id: doc.expedienteId });
  const conTraza =
    !sinTraza && (puedeEditarConTrazaDocumentoContrato(permisos, { id: doc.expedienteId }, doc.etapa) || (await puedeCambiarDocumentoDelMes(id, permisos, session.userId)));
  if (!sinTraza && !conTraza) {
    return NextResponse.json({ error: "No tiene permiso para eliminar este documento." }, { status: 403 });
  }

  try {
    const { storagePath } = sinTraza
      ? await eliminarDocumentoContratoSinTraza(id)
      : await eliminarDocumentoContratoConTraza(id, session.userId, datosPeticion(req.headers));
    await deleteDocumento(storagePath).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo eliminar el documento." }, { status: 400 });
  }
}
