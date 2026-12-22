import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { verificarSesion as getSession } from "@/lib/permisos";
import { crearDiaNoLaborado, textoAjuste, CALENDARIO_LABORAL_TAG } from "@/lib/calendario-laboral";

export async function POST(req: NextRequest) {
  const session = await getSession();
  const volver = new URL("/admin/calendario-laboral", req.url);
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  if (session.rol !== "ADMIN") {
    volver.searchParams.set("error", "No tiene permiso.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const form = await req.formData();
  const habil = String(form.get("tipo") || "") === "HABIL";
  let ajustados = 0;
  try {
    ajustados = await crearDiaNoLaborado(String(form.get("fecha") || ""), String(form.get("motivo") || ""), habil);
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo registrar el día.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  revalidateTag(CALENDARIO_LABORAL_TAG, { expire: 0 });
  volver.searchParams.set("ok", `${habil ? "Día hábil registrado." : "Día no laborado registrado."}${textoAjuste(ajustados)}`);
  return NextResponse.redirect(volver, { status: 303 });
}
