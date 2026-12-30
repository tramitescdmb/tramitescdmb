import { NextRequest, NextResponse } from "next/server";
import { leerEnvio } from "@/lib/red-monitoreo-sismos";
import { guardarSismos } from "@/lib/red-monitoreo-sismos-datos";
import { extractorAutorizado } from "@/lib/red-monitoreo-token";

export const runtime = "nodejs";

const MAX_CARACTERES = 4_000_000;

export async function POST(req: NextRequest) {
  if (!extractorAutorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const texto = await req.text();
  if (texto.length > MAX_CARACTERES) return NextResponse.json({ error: "Envío demasiado grande." }, { status: 413 });
  let envio;
  try {
    envio = leerEnvio(JSON.parse(texto));
  } catch {
    envio = null;
  }
  if (!envio) return NextResponse.json({ error: "El envío no tiene la forma esperada." }, { status: 400 });
  await guardarSismos(envio);
  return NextResponse.json({ ok: true, estaciones: envio.estaciones.length, sismos: envio.sismos.length });
}
