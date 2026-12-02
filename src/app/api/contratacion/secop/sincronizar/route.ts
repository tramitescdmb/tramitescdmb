import { NextRequest, NextResponse } from "next/server";
import { sincronizarSecopTodos } from "@/lib/contratacion";
import { sincronizarContratistasConDominio } from "@/lib/contratistas-directorio";
import { registrarEjecucion } from "@/lib/procesos-programados";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const resultado = await registrarEjecucion("secop", "programado", null, async () => {
    // GECON cruza aquí sus contratistas con el directorio activo (antes lo hacía la sincronización de usuarios del SIC).
    const directorio = await sincronizarContratistasConDominio().catch((err) => ({ pendientes: 0, vinculados: 0, mensaje: String(err) }));
    return { ...(await sincronizarSecopTodos()), directorio };
  });
  return NextResponse.json(resultado);
}
