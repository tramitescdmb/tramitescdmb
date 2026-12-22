import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { accesoRedMonitoreo, filasDescarga, leerConsulta, MAX_FILAS_DESCARGA } from "@/lib/red-monitoreo-datos";
import { diaRepresentativo, REDES } from "@/lib/red-monitoreo";

export const runtime = "nodejs";

const CAMPOS = [
  "red",
  "codigo_estacion",
  "estacion",
  "municipio",
  "latitud",
  "longitud",
  "parametro",
  "unidad",
  "fecha",
  "valor",
  "menor_que",
  "horas_validas",
  "dia_representativo",
];

const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
const decimal = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** Descarga en CSV (abre en Excel) de lo que muestra la consulta, siempre con el dato diario. */
export async function GET(req: NextRequest) {
  const { abierto, esAdmin } = await accesoRedMonitoreo();
  if (!abierto && !esAdmin) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  const c = await leerConsulta(Object.fromEntries(req.nextUrl.searchParams), esAdmin);
  const filas = await filasDescarga(c);
  if (filas.length > MAX_FILAS_DESCARGA) {
    return NextResponse.json({ error: "El periodo tiene demasiados datos. Elija una estación o un periodo más corto." }, { status: 413 });
  }

  const porId = new Map(c.estaciones.map((e) => [e.id, e]));
  const data = filas.map((f) => {
    const e = porId.get(f.estacionId)!;
    return [
      REDES[c.red].nombre,
      seguro(e.codigo),
      seguro(e.nombre),
      e.municipio ?? "",
      decimal(e.latitud),
      decimal(e.longitud),
      c.parametro.nombre,
      c.parametro.unidad ?? "por confirmar",
      f.fecha.toISOString().slice(0, 10),
      decimal(f.valor),
      f.menorQue ? "SI" : "NO",
      f.horas ?? "",
      diaRepresentativo(f.horas) ? "SI" : "NO",
    ];
  });
  return new NextResponse("\uFEFF" + Papa.unparse({ fields: CAMPOS, data }, { delimiter: ";" }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="red-monitoreo-${c.parametro.codigo.toLowerCase()}-${c.desde}-a-${c.hasta}.csv"`,
    },
  });
}
