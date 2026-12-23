import { NextRequest, NextResponse } from "next/server";
import { validarDocumento } from "@/lib/sello-copia-servidor";
import type { HuellasCopia } from "@/lib/sello-copia";
import { verificarLimiteEnvio } from "@/lib/anti-abuso";
import { datosPeticion } from "@/lib/auditoria-doc";

const HUELLA = /^[0-9a-f]{64}$/;

function leerCopia(valor: unknown): HuellasCopia | null {
  const c = valor as { huella?: unknown; sello?: { huellaCuerpo?: unknown; codigo?: unknown } } | null | undefined;
  if (typeof c?.huella !== "string" || !HUELLA.test(c.huella)) return null;
  const { huellaCuerpo, codigo } = c.sello ?? {};
  const sello = typeof huellaCuerpo === "string" && HUELLA.test(huellaCuerpo) && typeof codigo === "string" ? { huellaCuerpo, codigo } : undefined;
  return { huella: c.huella, sello };
}

export async function POST(req: NextRequest) {
  const { ip } = datosPeticion(req.headers);
  const limite = await verificarLimiteEnvio(ip, "validar-firma", { porHora: 60, porDia: 300 });
  if (!limite.permitido) return NextResponse.json({ error: limite.motivo }, { status: 429 });
  const body = await req.json().catch(() => null);
  const csv = typeof body?.csv === "string" ? body.csv.trim() : "";
  const copia = leerCopia(body?.copia);
  if (!csv && !copia) return NextResponse.json({ error: "Indique el código seguro de verificación (CSV) o elija el archivo." }, { status: 400 });
  const documentos = await validarDocumento(csv, copia);
  return NextResponse.json(
    {
      documentos: documentos.map((d) => ({
        ...d,
        firmas: d.firmas.map((f) => ({ ...f, fechaHora: f.fechaHora.toISOString(), selloTiempoEn: f.selloTiempoEn?.toISOString() ?? null })),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
