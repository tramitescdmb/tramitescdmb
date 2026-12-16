import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { registrarAsignacionCargo } from "@/lib/cargos-asignacion";

/** Registra un nombramiento o un encargo de un cargo único (Usuarios → Cargos y encargos). Solo el administrador. */
export async function POST(req: NextRequest) {
  const volver = new URL("/usuarios/cargos", req.url);
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    volver.searchParams.set("error", "Solo el administrador registra nombramientos y encargos.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  try {
    const form = await req.formData();
    const texto = (k: string) => String(form.get(k) ?? "").trim();
    const archivo = form.get("pdf");
    const pdf = archivo instanceof File ? { contenido: Buffer.from(await archivo.arrayBuffer()), nombre: archivo.name } : { contenido: Buffer.alloc(0), nombre: "" };
    const r = await registrarAsignacionCargo(
      {
        tipo: texto("tipo") === "ENCARGO" ? "ENCARGO" : "NOMBRAMIENTO",
        denominacion: texto("denominacion"),
        dependenciaId: texto("dependenciaId"),
        usuarioId: texto("usuarioId"),
        actoTipo: texto("actoTipo"),
        actoNumero: texto("actoNumero"),
        actoFecha: texto("actoFecha"),
        desde: texto("desde"),
        hasta: texto("hasta") || null,
      },
      pdf,
      session.userId
    );
    volver.searchParams.set("ok", r.aplicada ? "Listo: el cambio de cargo ya rige." : "Registrado: el proceso diario lo aplica el día en que empieza a regir.");
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo registrar.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
