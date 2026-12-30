import { NextRequest, NextResponse } from "next/server";
import { accesoRedMonitoreo, busquedaDe, filasDescarga, leerConsulta, pedidoInexistente } from "@/lib/red-monitoreo-datos";
import { diaRepresentativo, REDES } from "@/lib/red-monitoreo";
import { decimal, respuestaCsvPorPartes, seguro } from "@/lib/red-monitoreo-csv";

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

export async function GET(req: NextRequest) {
  const { descarga, esAdmin } = await accesoRedMonitoreo();
  if (!descarga) return NextResponse.json({ error: "La consulta todavía no está disponible." }, { status: 404 });
  // «estacion» se repite cuando se eligen varias.
  const pedido = busquedaDe(req.nextUrl.searchParams);
  const noExiste = await pedidoInexistente(pedido, esAdmin);
  if (noExiste) return NextResponse.json({ error: noExiste }, { status: 400 });
  const c = await leerConsulta(pedido, esAdmin);
  async function* partes() {
    for await (const { estacion: e, filas } of filasDescarga(c)) {
      yield filas.map((f) => [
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
      ]);
    }
  }
  return respuestaCsvPorPartes(`${c.parametro.codigo.toLowerCase()}-${c.desde}-a-${c.hasta}`, CAMPOS, partes());
}
