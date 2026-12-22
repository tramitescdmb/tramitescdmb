import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { armarInforme } from "@/lib/red-monitoreo-informe";
import { leerConsultaInforme } from "@/lib/red-monitoreo-informe-consulta";
import { informeWord } from "@/lib/red-monitoreo-informe-word";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const c = await leerConsultaInforme({ desde: q.get("desde") ?? undefined, hasta: q.get("hasta") ?? undefined, estacion: q.getAll("estacion") });
  const informe = c && (await armarInforme(c.elegidas, c.rango));
  if (!informe || informe.contaminantes.length === 0) return NextResponse.json({ error: "Sin datos en el periodo." }, { status: 404 });
  return new NextResponse(new Uint8Array(await informeWord(informe)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="informe-calidad-del-aire-${c.rango.desde}-a-${c.rango.hasta}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
