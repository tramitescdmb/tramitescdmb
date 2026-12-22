import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { armarInforme } from "@/lib/red-monitoreo-informe";
import { armarInformeAgua } from "@/lib/red-monitoreo-informe-agua";
import { informeAguaWord } from "@/lib/red-monitoreo-informe-agua-word";
import { leerConsultaInforme, type ConsultaInforme } from "@/lib/red-monitoreo-informe-consulta";
import { informeWord } from "@/lib/red-monitoreo-informe-word";

export const runtime = "nodejs";

async function documento({ red, elegidas, rango }: ConsultaInforme): Promise<{ nombre: string; archivo: Buffer } | null> {
  if (red === "MDC") {
    const informe = await armarInformeAgua(elegidas, rango);
    return informe.puntos.length ? { nombre: "informe-corrientes-hidricas", archivo: await informeAguaWord(informe) } : null;
  }
  const informe = await armarInforme(elegidas, rango);
  return informe.contaminantes.length ? { nombre: "informe-calidad-del-aire", archivo: await informeWord(informe) } : null;
}

export async function GET(req: NextRequest) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const c = await leerConsultaInforme({ red: q.get("red") ?? undefined, desde: q.get("desde") ?? undefined, hasta: q.get("hasta") ?? undefined, estacion: q.getAll("estacion") });
  const d = c && (await documento(c));
  if (!d) return NextResponse.json({ error: "Sin datos en el periodo." }, { status: 404 });
  return new NextResponse(new Uint8Array(d.archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${d.nombre}-${c.rango.desde}-a-${c.rango.hasta}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
