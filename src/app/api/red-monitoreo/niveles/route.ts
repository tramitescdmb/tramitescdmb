import { NextRequest, NextResponse } from "next/server";
import { CONTAMINANTES_NIVEL } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { decimal, respuestaCsv, seguro } from "@/lib/red-monitoreo-csv";
import { NIVELES } from "@/lib/red-monitoreo-niveles";
import { consultarNiveles } from "@/lib/red-monitoreo-vistas";

export const runtime = "nodejs";

const CAMPOS = ["desde", "hasta", "estacion", "contaminante", "tiempo_exposicion", "nivel_mas_alto", "mayor_concentracion_ug_m3", "fecha_mayor_concentracion", "horas_en_prevencion_o_mas", "nivel_con_condicion_de_declaratoria"];

export async function GET(req: NextRequest) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const r = await consultarNiveles({ ...Object.fromEntries(q), estacion: q.getAll("estacion") });
  if (!r) return NextResponse.json({ error: "Sin datos por hora registrados." }, { status: 404 });
  return respuestaCsv(
    `niveles-${r.periodo.desde}-a-${r.periodo.hasta}`,
    CAMPOS,
    r.lista.map((e) => {
      const c = CONTAMINANTES_NIVEL.find((x) => x.codigo === e.contaminante)!;
      return [e.desde, e.hasta, seguro(r.nombre(e.estacionId)), c.nombre, c.tiempo, NIVELES[e.nivel - 1].nombre, decimal(e.pico), e.fechaPico, e.horas, e.declaratoria ? NIVELES[e.declaratoria - 1].nombre : "No se cumple"];
    }),
  );
}
