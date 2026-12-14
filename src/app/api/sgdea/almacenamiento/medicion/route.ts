import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { asegurarVolumenesIniciales, debeMedirse } from "@/lib/almacenamiento-espacio";

export const runtime = "nodejs";

/**
 * Medición del tamaño de las carpetas vigiladas. La hace el servidor como root (deploy/bin/medir-almacenamiento.sh),
 * porque la plataforma no puede leer todas las carpetas (por ejemplo, las de respaldos). Protegido con CRON_SECRET.
 *   GET  → «id<TAB>ruta» de cada unidad que toca medir (una por línea)
 *   POST → { id, bytes } con el resultado
 */
function autorizado(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  return Boolean(secreto) && req.headers.get("authorization") === `Bearer ${secreto}`;
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  await asegurarVolumenesIniciales();
  const ahora = new Date();
  const vols = await db.volumenAlmacenamiento.findMany({ where: { activo: true, medirCarpeta: true } });
  const lineas = vols.filter((v) => debeMedirse(v, ahora) && !/[\t\n]/.test(v.ruta)).map((v) => `${v.id}\t${v.ruta}`);
  return new NextResponse(lineas.join("\n") + (lineas.length ? "\n" : ""), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const datos = (await req.json().catch(() => null)) as { id?: unknown; bytes?: unknown } | null;
  const id = typeof datos?.id === "string" ? datos.id : "";
  const bytes = typeof datos?.bytes === "number" || typeof datos?.bytes === "string" ? String(datos.bytes).trim() : "";
  if (!id || !/^\d{1,20}$/.test(bytes)) return NextResponse.json({ error: "Datos incompletos." }, { status: 400 });
  const r = await db.volumenAlmacenamiento.updateMany({ where: { id }, data: { usoCarpetaBytes: BigInt(bytes), usoCarpetaEn: new Date() } });
  return NextResponse.json({ ok: r.count === 1 });
}
