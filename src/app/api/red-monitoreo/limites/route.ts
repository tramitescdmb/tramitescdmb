import { NextResponse } from "next/server";
import { accesoRedMonitoreo, catalogoRed } from "@/lib/red-monitoreo-datos";
import { decimal, respuestaCsv, seguro } from "@/lib/red-monitoreo-csv";
import { comparar, consultarLimites, type Resultado } from "@/lib/red-monitoreo-limites";

export const runtime = "nodejs";

const CAMPOS = ["anio", "estacion", "contaminante", "tiempo_exposicion", "limite_ug_m3", "dias_validos", "dias_sobre_el_limite", "media_anual_ug_m3", "maximo_ug_m3", "fecha_maximo", "resultado", "limite_desde_2030_ug_m3", "resultado_con_limite_2030"];
const TEXTO: Record<Resultado, string> = { cumple: "Cumple", supera: "Supera el límite", insuficiente: "Datos insuficientes" };

/** Todos los años, para comparar en Excel. */
export async function GET() {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const [{ estaciones }, datos] = await Promise.all([catalogoRed(), consultarLimites()]);
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const redondeo = (n: number) => decimal(Math.round(n * 100) / 100);
  const filas = comparar(datos)
    .sort((a, b) => b.dato.anio - a.dato.anio)
    .map(({ limite: l, dato: d, resultado, resultado2030 }) => [
      d.anio,
      seguro(nombres.get(d.estacionId) ?? d.estacionId),
      l.contaminante,
      l.tiempo,
      l.valor,
      d.n,
      l.anual ? "" : d.sobre,
      l.anual ? redondeo(d.media) : "",
      l.anual ? "" : redondeo(d.maximo),
      l.anual ? "" : d.fechaMaximo,
      TEXTO[resultado],
      l.desde2030 ?? "",
      resultado2030 ? TEXTO[resultado2030] : "",
    ]);
  return respuestaCsv("niveles-maximos-permisibles", CAMPOS, filas);
}
