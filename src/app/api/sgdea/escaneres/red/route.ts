import { NextRequest, NextResponse } from "next/server";
import { configuracionParaServidor, registrarAplicacion } from "@/lib/escaneres-red";

export const runtime = "nodejs";

/**
 * Uso exclusivo del servicio del servidor (deploy/bin/escaneres-red.mjs, como root, con CRON_SECRET): GET entrega
 * los recursos compartidos de los escáneres que debe publicar; POST recibe el resultado de aplicarlos.
 */
function autorizado(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  return Boolean(secreto) && req.headers.get("authorization") === `Bearer ${secreto}`;
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const c = await configuracionParaServidor();
  return NextResponse.json(c, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const cuerpo = (await req.json().catch(() => null)) as { resultados?: { id: string; ok: boolean; error?: string | null }[] } | null;
  const resultados = Array.isArray(cuerpo?.resultados) ? cuerpo!.resultados.filter((r) => r && typeof r.id === "string") : [];
  await registrarAplicacion(resultados);
  return NextResponse.json({ ok: true, recibidos: resultados.length });
}
