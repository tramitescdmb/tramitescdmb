import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { procesarCargosDelDia } from "@/lib/cargos-asignacion";
import { registrarEjecucion } from "@/lib/procesos-programados";

/** Proceso diario de cargos y encargos: aplica los programados y devuelve los encargos vencidos. */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  return NextResponse.json(await registrarEjecucion("cargos", "programado", null, () => procesarCargosDelDia()));
}

export async function POST(req: NextRequest) {
  const volver = new URL("/admin/procesos", req.url);
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    volver.searchParams.set("error", "Solo el administrador del sistema ejecuta procesos.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  try {
    const r = await registrarEjecucion("cargos", "manual", session.userId, () => procesarCargosDelDia());
    volver.searchParams.set(r.ok ? "ok" : "error", `Cargos y encargos: ${r.aplicadas} aplicado(s), ${r.terminadas} encargo(s) terminado(s)${r.errores.length ? `; errores: ${r.errores.join(" | ")}` : ""}.`);
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo ejecutar el proceso.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
