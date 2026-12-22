import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { extractorAutorizado } from "@/lib/red-monitoreo-token";

export const runtime = "nodejs";

/** Entrega el extractor para bajarlo con curl desde el servidor Oracle. */
export async function GET(req: NextRequest) {
  if (!extractorAutorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const contenido = await readFile(join(process.cwd(), "scripts", "red-monitoreo", "extraer-red-monitoreo.sh"), "utf8");
  return new NextResponse(contenido.replace(/\r\n/g, "\n"), { headers: { "Content-Type": "text/x-shellscript; charset=utf-8" } });
}
