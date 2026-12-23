import { NextResponse } from "next/server";
import { esRed, fechaValida } from "@/lib/red-monitoreo";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";

export const runtime = "nodejs";

/** Qué estaciones y parámetros tienen datos entre dos fechas, para los selectores de las consultas. */
export async function GET(req: Request) {
  if (!(await accesoRedMonitoreo()).puede) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = new URL(req.url).searchParams;
  const red = q.get("red") ?? undefined;
  const [desde, hasta] = [fechaValida(q.get("desde")), fechaValida(q.get("hasta"))];
  if (!esRed(red) || !desde || !hasta) return NextResponse.json({ error: "Consulta incompleta." }, { status: 400 });
  const rango = desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde };
  return NextResponse.json({ con: await coberturaRed(red, rango) }, { headers: { "Cache-Control": "private, max-age=300" } });
}
