import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { consultarFicha } from "@/lib/red-monitoreo-ficha-estacion";

export const runtime = "nodejs";

/** Datos de una estación, para la ficha que se abre al tocarla en un mapa. */
export async function GET(req: NextRequest) {
  const { puede, esAdmin } = await accesoRedMonitoreo();
  if (!puede) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const ficha = await consultarFicha(q.get("id") ?? "", q.get("parametro"), esAdmin);
  return ficha ? NextResponse.json(ficha, { headers: { "Cache-Control": "private, max-age=300" } }) : NextResponse.json({ error: "La estación no existe." }, { status: 404 });
}
