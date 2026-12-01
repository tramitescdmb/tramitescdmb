import { NextRequest, NextResponse } from "next/server";
import { cargarVisitasSinca } from "@/lib/sinca-visitas";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Recibe el archivo de visitas y etapas que arma scripts/sinca-visitas/extraer-visitas.sh
 * en el servidor de Oracle (texto plano, una línea por registro) y reemplaza las tablas
 * SincaVisita y SincaEtapa. Usa el mismo token del extractor del fondo histórico.
 */
export async function POST(req: NextRequest) {
  const token = process.env.FONDO_INGEST_TOKEN?.trim();
  if (!token || req.headers.get("authorization") !== `Bearer ${token}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const resultado = await cargarVisitasSinca(await req.text());
    return NextResponse.json(resultado, { status: resultado.ok ? 200 : 400 });
  } catch (e) {
    return NextResponse.json({ error: "Error interno.", detalle: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
