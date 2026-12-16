import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { sincronizarDirectorioNocturno } from "@/lib/directorio-usuarios";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { procesarCargosDelDia } from "@/lib/cargos-asignacion";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  // Cargos y encargos van con la sincronización nocturna del directorio (3:30 a. m.): aplica los programados y devuelve los
  // encargos vencidos. Si falla, no detiene la sincronización.
  const cargos = await registrarEjecucion("cargos", "programado", null, () => procesarCargosDelDia()).catch((err: unknown) => ({
    ok: false,
    error: err instanceof Error ? err.message : String(err),
  }));
  const directorio = await registrarEjecucion("directorio", "programado", null, () => sincronizarDirectorioNocturno());
  return NextResponse.json({ ...directorio, cargos });
}

export async function POST(req: NextRequest) {
  const volver = new URL("/admin/procesos", req.url);
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    volver.searchParams.set("error", "Solo el administrador del sistema ejecuta procesos.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  try {
    const r = await registrarEjecucion("directorio", "manual", session.userId, () => sincronizarDirectorioNocturno());
    if (!r.ok) volver.searchParams.set("error", r.mensaje ?? "No se pudo sincronizar con el directorio activo.");
    else
      volver.searchParams.set(
        "ok",
        `Cuentas temporales: ${r.convertidos} de ${r.temporales} pasaron al dominio.`,
      );
  } catch (err) {
    volver.searchParams.set("error", err instanceof Error ? err.message : "No se pudo ejecutar el proceso.");
  }
  return NextResponse.redirect(volver, { status: 303 });
}
