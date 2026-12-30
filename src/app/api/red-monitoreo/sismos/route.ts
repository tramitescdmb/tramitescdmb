import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { csvSismos, estacionesDe, inicioDe, periodoDe, sismosDe } from "@/lib/red-monitoreo-sismos";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { puede, descarga } = await accesoRedMonitoreo();
  if (!puede || !descarga) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const envio = await leerSismos();
  if (!envio) return NextResponse.json({ error: "Sin datos." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const periodo = periodoDe(q.get("periodo"));
  const csv = csvSismos(sismosDe(envio, estacionesDe(envio), { municipio: q.get("municipio"), desde: inicioDe(periodo, envio) }));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sismos-jurisdiccion-${periodo}.csv"` } });
}
