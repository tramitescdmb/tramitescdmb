import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { datosPeticion } from "@/lib/auditoria-doc";
import { MENSAJE_RUTA_AJENA, problemaArchivoSubido, rutaDeExpediente } from "@/lib/storage";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";
import { registrarPropuesta } from "@/lib/gecon-propuesta";

/** Registra la propuesta ya subida (o una nueva versión) y pide al oferente que la firme (paso 14). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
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
    const r = await registrarPropuesta(
      { expedienteId: id, nombre, storagePath, mimeType, tamanoBytes, hashSha256: body.hashSha256 ? String(body.hashSha256) : null },
      session.userId,
      datosPeticion(req.headers)
    );
    return NextResponse.json(r, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo registrar la propuesta." }, { status: 400 });
  }
}
