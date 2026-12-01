import { NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { descargarDocumento } from "@/lib/storage";
import { rutaImagenMemorando } from "@/lib/memorandos-imagenes";

/** Muestra una imagen del cuerpo de un memorando a quien tiene sesión (el nombre es aleatorio e imposible de adivinar). */
export async function GET(_req: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("No autenticado.", { status: 401 });
  const { nombre } = await params;
  const ruta = rutaImagenMemorando(nombre);
  if (!ruta) return new NextResponse("No encontrada.", { status: 404 });
  try {
    const bytes = await descargarDocumento(ruta);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": nombre.endsWith(".png") ? "image/png" : "image/jpeg",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("No encontrada.", { status: 404 });
  }
}
