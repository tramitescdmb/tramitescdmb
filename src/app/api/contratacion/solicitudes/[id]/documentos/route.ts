import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { MENSAJE_RUTA_AJENA, problemaArchivoSubido, rutaDeExpediente } from "@/lib/storage";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";
import { registrarDocumentoSolicitud } from "@/lib/gecon-solicitudes";

/** Registra un documento ya subido en su ranura de la solicitud y pide su firma, si la exige. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const nombre = String(body.nombre || "").trim();
  const storagePath = String(body.storagePath || "").trim();
  const mimeType = String(body.mimeType || "").trim();
  const tamanoBytes = Number(body.tamanoBytes) || 0;
  if (!nombre || !storagePath || !mimeType) return NextResponse.json({ error: "Faltan datos del archivo subido." }, { status: 400 });
  if (!rutaDeExpediente(storagePath, id)) return NextResponse.json({ error: MENSAJE_RUTA_AJENA }, { status: 400 });
  const problema = await problemaArchivoSubido(storagePath, await db.documentoContrato.count({ where: { storagePath } }));
  if (problema) return NextResponse.json({ error: problema }, { status: 409 });
  if (tamanoBytes > TAMANO_MAXIMO_CONTRATACION_BYTES) return NextResponse.json({ error: mensajeArchivoDemasiadoGrandeContratacion(nombre) }, { status: 400 });

  try {
    const documentoId = await registrarDocumentoSolicitud(
      {
        expedienteId: id,
        ranura: String(body.ranura ?? ""),
        nombre,
        storagePath,
        mimeType,
        tamanoBytes,
        hashSha256: body.hashSha256 ? String(body.hashSha256) : null,
        firmanteId: body.firmanteId ? String(body.firmanteId) : null,
        revisorId: body.revisorId ? String(body.revisorId) : null,
      },
      permisos,
      session.userId,
      datosPeticion(req.headers)
    );
    return NextResponse.json({ id: documentoId }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo registrar el documento." }, { status: 400 });
  }
}
