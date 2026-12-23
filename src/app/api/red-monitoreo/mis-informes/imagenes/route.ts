import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/permisos";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { IMAGEN_GRANDE, IMAGEN_OTRO_TIPO, MAX_IMAGEN, rutaImagen, tipoImagen } from "@/lib/red-monitoreo-panel-imagenes";
import { uploadDocumento } from "@/lib/storage";

export const runtime = "nodejs";

const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status });

/** Guarda una imagen para un bloque de texto y devuelve su nombre. */
export async function POST(req: NextRequest) {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !construye) return error("No autorizado.", 403);
  // El formulario agrega unos cientos de bytes a la imagen: lo que pase de eso no se lee.
  if (Number(req.headers.get("content-length")) > MAX_IMAGEN + 10_000) return error(IMAGEN_GRANDE, 413);
  const archivo = await req.formData().then((d) => d.get("imagen"), () => null);
  if (!(archivo instanceof File)) return error("No llegó la imagen.", 400);
  if (archivo.size > MAX_IMAGEN) return error(IMAGEN_GRANDE, 413);
  const bytes = Buffer.from(await archivo.arrayBuffer());
  const tipo = tipoImagen(bytes);
  if (!tipo) return error(IMAGEN_OTRO_TIPO, 400);
  const nombre = `${randomUUID()}.${tipo}`;
  await uploadDocumento(rutaImagen(sesion.userId, nombre)!, bytes, tipo === "png" ? "image/png" : "image/jpeg");
  return NextResponse.json({ nombre });
}
