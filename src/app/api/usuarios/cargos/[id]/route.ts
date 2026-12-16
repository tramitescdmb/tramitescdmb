import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { anularAsignacionCargo, terminarEncargoCargo } from "@/lib/cargos-asignacion";

/** Anula una asignación programada o termina hoy un encargo vigente, con motivo. Solo el administrador. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const volver = new URL("/usuarios/cargos", req.url);
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    volver.searchParams.set("error", "Solo el administrador cambia nombramientos y encargos.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  try {
    const form = await req.formData();
    const accion = String(form.get("accion") ?? "");
    const motivo = String(form.get("motivo") ?? "").trim();
    if (accion === "anular") {
      await anularAsignacionCargo(id, session.userId, motivo);
      volver.searchParams.set("ok", "Anulado.");
    } else if (accion === "terminar") {
      if (motivo.length < 5) throw new Error("Escriba el motivo para terminar el encargo antes de la fecha.");
      if (!(await terminarEncargoCargo(id, session.userId, motivo))) throw new Error("Ese encargo ya no está vigente.");
      volver.searchParams.set("ok", "Encargo terminado: el titular recupera el cargo.");
    } else {
      throw new Error("Acción no válida.");
    }
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo hacer el cambio.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
