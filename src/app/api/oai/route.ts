import { NextRequest, NextResponse } from "next/server";
import { responderOai } from "@/lib/oai-pmh";
import { interoperabilidadActiva } from "@/lib/complementos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Punto de cosecha OAI-PMH 2.0: público, solo lectura, solo metadatos de expedientes de acceso público. */
async function atender(parametros: URLSearchParams, req: NextRequest) {
  if (!(await interoperabilidadActiva())) return new NextResponse("Servicio desactivado.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "3600" } });
  const args: Record<string, string> = {};
  const repetidos: string[] = [];
  for (const [k, v] of parametros) {
    if (k in args) repetidos.push(k);
    else args[k] = v;
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "sgdea";
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const repositorio = process.env.OAI_REPOSITORIO?.trim() || host.replace(/:\d+$/, "");
  const xml = await responderOai(args, repetidos, `${proto}://${host}/api/oai`, repositorio, process.env.OAI_NOMBRE?.trim() || "Archivo electrónico (SGDEA)");
  return new NextResponse(xml, { headers: { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  return atender(req.nextUrl.searchParams, req);
}

export async function POST(req: NextRequest) {
  const cuerpo = new URLSearchParams(await req.text());
  return atender(cuerpo, req);
}
