import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { db } from "@/lib/db";
import { descargar } from "@/lib/almacen";

/** PDF del acto administrativo de un nombramiento o encargo. Solo el administrador. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const a = await db.asignacionCargo.findUnique({ where: { id }, select: { pdfStoragePath: true, pdfNombre: true } });
  if (!a) return NextResponse.json({ error: "No existe." }, { status: 404 });
  const contenido = await descargar("documentos", a.pdfStoragePath);
  return new NextResponse(new Uint8Array(contenido), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(a.pdfNombre)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
