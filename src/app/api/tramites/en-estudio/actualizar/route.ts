import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { cargarSolicitudesEstudio } from "@/lib/sinca-estudio";
import { sincaConfigurado } from "@/lib/sinca";

export const maxDuration = 300;

/** Actualización manual (administrador) de «En estudio por migrar». La diaria corre tras la sincronización de SINCA. */
export async function POST(req: NextRequest) {
  const volver = new URL("/admin/procesos", req.url);
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    volver.searchParams.set("error", "Solo el administrador del sistema ejecuta procesos.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  if (!sincaConfigurado()) {
    volver.searchParams.set("error", "La conexión con SINCA 1.0 no está configurada en este servidor.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  try {
    const r = await registrarEjecucion("sinca-estudio", "manual", session.userId, () => cargarSolicitudesEstudio());
    volver.searchParams.set(
      r.ok ? "ok" : "error",
      r.ok ? `En estudio por migrar actualizado: ${r.enEstudio} solicitudes (${r.enGestion} en gestión, ${r.sinMovimiento} sin movimiento).` : `No se actualizó: ${r.error}`
    );
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo ejecutar el proceso.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
