import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { buildStoragePath, crearUrlSubidaFirmada } from "@/lib/storage";
import { verificarPuedeCargarPropuesta } from "@/lib/gecon-propuesta";

/** Prepara la subida de la propuesta del oferente (PDF), si le toca presentarla. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const fileName = body?.fileName ? String(body.fileName) : "";
  if (!fileName) return NextResponse.json({ error: "Falta fileName." }, { status: 400 });
  if (!/\.pdf$/i.test(fileName)) return NextResponse.json({ error: "La propuesta debe ser un PDF, para poder firmarla en el SIC." }, { status: 400 });
  try {
    await verificarPuedeCargarPropuesta(id, session.userId);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No puede cargar la propuesta." }, { status: 403 });
  }
  const path = buildStoragePath(id, fileName);
  const { token } = await crearUrlSubidaFirmada(path);
  return NextResponse.json({ path, token });
}
