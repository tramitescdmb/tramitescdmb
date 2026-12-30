import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { csvSismos, estacionesDe, rangoSismos, sismosDe } from "@/lib/red-monitoreo-sismos";
import { filtrarSismos, leerFiltrosSismos } from "@/lib/red-monitoreo-sismos-analisis";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { puede, descarga } = await accesoRedMonitoreo();
  if (!puede || !descarga) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const envio = await leerSismos();
  if (!envio) return NextResponse.json({ error: "Sin datos." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const rango = rangoSismos({ periodo: q.get("periodo"), desde: q.get("desde"), hasta: q.get("hasta") }, envio);
  const sismos = sismosDe(envio, estacionesDe(envio), { municipio: q.get("municipio"), soloDentro: q.get("zona") === "dentro", inicio: rango.inicio, fin: rango.fin });
  // La zona ya quedó aplicada arriba, con el municipio.
  const csv = csvSismos(filtrarSismos(sismos, { ...leerFiltrosSismos(Object.fromEntries(q)), zona: null }));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sismos-jurisdiccion-${rango.desde}-a-${rango.hasta}.csv"` } });
}
