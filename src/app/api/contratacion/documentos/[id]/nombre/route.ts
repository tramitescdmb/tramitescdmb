import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  obtenerPermisosUsuario,
  puedeSubirDocumentoContrato,
  puedeValidarDocumentoContrato,
  verificarSesion as getSession,
} from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { MENSAJE_EXPEDIENTE_CERRADO } from "@/lib/archivo-central";
import { editarDocumentoContratoConTraza } from "@/lib/contratacion";
import { claveEducacion, componerNombreSoporte, faltaNombre } from "@/lib/gecon-soportes";
import { puedeCargarEnRanura, ranuraPorClave } from "@/lib/gecon-solicitud";
import { obtenerSolicitud, paraPermisos } from "@/lib/gecon-solicitudes";

/**
 * Pone el nombre a un soporte de educación (qué título, curso o diplomado es). En la solicitud lo hace quien puede cargar
 * esa casilla; en el expediente, quien carga o valida la etapa, y solo si le falta el nombre (lo demás, con «Editar»).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const doc = await db.documentoContrato.findUnique({
    where: { id },
    select: {
      nombre: true,
      storagePath: true,
      categoria: true,
      etapa: true,
      expedienteId: true,
      requisito: { select: { nombre: true, codigoFormato: true } },
      expediente: { select: { cerrado: true, eliminado: true, esSolicitud: true, contratistaId: true, dependenciaSolicitanteId: true } },
    },
  });
  if (!doc || doc.expediente.eliminado) return NextResponse.json({ error: "El documento no existe." }, { status: 404 });
  if (doc.expediente.cerrado) return NextResponse.json({ error: MENSAJE_EXPEDIENTE_CERRADO }, { status: 409 });
  const clave = claveEducacion(doc);
  if (!clave) return NextResponse.json({ error: "Solo se pone nombre así a los soportes de educación." }, { status: 400 });

  const expediente = { id: doc.expedienteId, contratistaId: doc.expediente.contratistaId, dependenciaSolicitanteId: doc.expediente.dependenciaSolicitanteId };
  let puede: boolean;
  if (doc.expediente.esSolicitud) {
    const s = await obtenerSolicitud(doc.expedienteId);
    puede = Boolean(s && puedeCargarEnRanura(permisos, paraPermisos(s), ranuraPorClave(clave)!));
  } else {
    puede = puedeValidarDocumentoContrato(permisos, expediente, doc.etapa) || puedeSubirDocumentoContrato(permisos, expediente, doc.etapa);
  }
  if (!puede) return NextResponse.json({ error: "No tiene permiso para ponerle nombre a este documento." }, { status: 403 });
  if (!doc.expediente.esSolicitud && !faltaNombre(doc)) {
    return NextResponse.json({ error: "Este documento ya tiene nombre. Recargue la página." }, { status: 409 });
  }

  const body = (await req.json().catch(() => null)) as { clase?: unknown; titulo?: unknown } | null;
  try {
    const nombre = componerNombreSoporte(clave, String(body?.clase ?? ""), String(body?.titulo ?? ""));
    await editarDocumentoContratoConTraza(id, { nombre }, session.userId, datosPeticion(req.headers));
    return NextResponse.json({ ok: true, nombre });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo guardar el nombre." }, { status: 400 });
  }
}
