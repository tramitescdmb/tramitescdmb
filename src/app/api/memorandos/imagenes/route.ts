import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos } from "@/lib/memorandos";
import { uploadDocumento } from "@/lib/storage";
import { anioColombia } from "@/lib/fecha";
import { MENSAJE_IMAGEN_GRANDE, rutaImagenMemorando, srcImagenMemorando, TAMANO_MAXIMO_IMAGEN_MEMORANDO, tipoImagen } from "@/lib/memorandos-imagenes";

/** Sube una imagen para el cuerpo de un memorando (PNG o JPG, hasta 1 MB) y devuelve su ruta para el editor. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) return NextResponse.json({ error: "No tiene acceso al módulo de memorandos." }, { status: 403 });
  let archivo: FormDataEntryValue | null;
  try {
    archivo = (await req.formData()).get("imagen");
  } catch {
    return NextResponse.json({ error: "No llegó la imagen." }, { status: 400 });
  }
  if (!archivo || typeof archivo === "string") return NextResponse.json({ error: "No llegó la imagen." }, { status: 400 });
  if (archivo.size > TAMANO_MAXIMO_IMAGEN_MEMORANDO) return NextResponse.json({ error: MENSAJE_IMAGEN_GRANDE }, { status: 400 });
  const bytes = Buffer.from(await archivo.arrayBuffer());
  if (bytes.length > TAMANO_MAXIMO_IMAGEN_MEMORANDO) return NextResponse.json({ error: MENSAJE_IMAGEN_GRANDE }, { status: 400 });
  const tipo = tipoImagen(bytes);
  if (!tipo) return NextResponse.json({ error: "Solo se admiten imágenes PNG o JPG." }, { status: 400 });
  const nombre = `${anioColombia()}-${randomUUID()}.${tipo}`;
  await uploadDocumento(rutaImagenMemorando(nombre)!, bytes, tipo === "png" ? "image/png" : "image/jpeg");
  return NextResponse.json({ src: srcImagenMemorando(nombre) });
}
