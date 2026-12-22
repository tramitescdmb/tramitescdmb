import { NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { progresoCopia, ultimaEjecucionSgdea } from "@/lib/sgdea-respaldo";

export const dynamic = "force-dynamic";

/** Avance de la copia del SGDEA en curso, para que la pantalla lo muestre en vivo. */
export async function GET() {
  const session = await getSession();
  if (!session || !puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }
  const [progreso, ejecuciones] = await Promise.all([progresoCopia(), ultimaEjecucionSgdea()]);
  const ultima = ejecuciones[0];
  return NextResponse.json(
    {
      progreso,
      ultima: ultima ? { id: ultima.id, inicio: ultima.inicio, fin: ultima.fin, ok: ultima.ok } : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
