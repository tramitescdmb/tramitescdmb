import { NextResponse } from "next/server";
import { verificarSesion } from "@/lib/permisos";
import { esRed, fechaValida } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { consultarConjunto } from "@/lib/red-monitoreo-panel-datos";

export const runtime = "nodejs";

/** Un parámetro resumido por estación y mes, para las piezas de un tablero. */
export async function GET(req: Request) {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !construye) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const red = q.get("red");
  const [desde, hasta] = [fechaValida(q.get("desde")), fechaValida(q.get("hasta"))];
  const c = esRed(red) && desde && hasta && desde <= hasta ? await consultarConjunto(red, q.get("parametro") ?? "", { desde, hasta }, q.get("dias") === "1", q.get("categorias") === "1") : null;
  return c ? NextResponse.json(c, { headers: { "Cache-Control": "private, max-age=300" } }) : NextResponse.json({ error: "Consulta incompleta." }, { status: 400 });
}
