import { NextResponse } from "next/server";
import { verificarSesion } from "@/lib/permisos";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { rutaImagen } from "@/lib/red-monitoreo-panel-imagenes";
import { descargarDocumento } from "@/lib/storage";

export const runtime = "nodejs";

/** Solo busca en la carpeta de quien tiene la sesión: nadie ve las imágenes de otra persona. */
export async function GET(_req: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const [sesion, { construye }, { nombre }] = await Promise.all([verificarSesion(), accesoRedMonitoreo(), params]);
  if (!sesion || !construye) return new NextResponse("No autorizado.", { status: 403 });
  const ruta = rutaImagen(sesion.userId, nombre);
  const bytes = ruta && (await descargarDocumento(ruta).catch(() => null));
  if (!bytes) return new NextResponse("No encontrada.", { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": nombre.endsWith(".png") ? "image/png" : "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
