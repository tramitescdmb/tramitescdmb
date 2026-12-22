import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { decimal, respuestaCsv, seguro } from "@/lib/red-monitoreo-csv";
import { consultarEstado } from "@/lib/red-monitoreo-vistas";

export const runtime = "nodejs";

/** Se corta, no se redondea: 74,96 % no debe leerse como 75 %. */
const porcentaje = (x: number | null) => (x === null ? "" : decimal(Math.floor(x * 1000 + 1e-9) / 10));

export async function GET(req: NextRequest) {
  const { descarga, esAdmin } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const { c, nombre, tramos, filas } = await consultarEstado({ ...Object.fromEntries(q), estacion: q.getAll("estacion") }, esAdmin);
  return respuestaCsv(
    `estado-${c.parametro.codigo.toLowerCase()}-${c.desde}-a-${c.hasta}`,
    ["estacion", "parametro", "desde", "hasta", "dias_validos_porcentaje", "dias_con_menos_de_18_horas", "interrupcion_dias", "interrupcion_desde", "interrupcion_hasta", ...tramos.map((t) => `porcentaje_${t.etiqueta.replace(" ", "_")}`)],
    filas.map((f) => [
      seguro(nombre(f.estacionId)),
      c.parametro.nombre,
      c.desde,
      c.hasta,
      porcentaje(f.total),
      f.parciales,
      f.interrupcion?.dias ?? 0,
      f.interrupcion?.desde ?? "",
      f.interrupcion?.hasta ?? "",
      ...f.tramos.map(porcentaje),
    ]),
  );
}
