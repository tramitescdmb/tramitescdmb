import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { verificarSesion as getSession } from "@/lib/permisos";
import { cambiarEstadoDiaNoLaborado, eliminarDiaNoLaborado, textoAjuste, CALENDARIO_LABORAL_TAG } from "@/lib/calendario-laboral";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const volver = new URL("/admin/calendario-laboral", req.url);
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  if (session.rol !== "ADMIN") {
    volver.searchParams.set("error", "No tiene permiso.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const form = await req.formData();
  const accion = String(form.get("accion") || "toggle");
  let ajustados = 0;
  try {
    if (accion === "eliminar") ajustados = await eliminarDiaNoLaborado(id);
    else ajustados = await cambiarEstadoDiaNoLaborado(id, String(form.get("activo") || "") === "true");
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo actualizar.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  revalidateTag(CALENDARIO_LABORAL_TAG, { expire: 0 });
  volver.searchParams.set("ok", `${accion === "eliminar" ? "Día eliminado." : "Día actualizado."}${textoAjuste(ajustados)}`);
  return NextResponse.redirect(volver, { status: 303 });
}
