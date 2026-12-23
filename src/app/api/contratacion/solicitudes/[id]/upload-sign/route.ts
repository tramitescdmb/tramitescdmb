import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { buildStoragePath, crearUrlSubidaFirmada } from "@/lib/storage";
import { extensionPermitidaEn, mensajeTipoNoPermitidoEn } from "@/lib/uploads-config";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { ranuraParaCargar } from "@/lib/gecon-solicitudes";

/** Prepara la subida de un documento a una ranura de la solicitud, si la persona puede cargar ahí. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = await req.json().catch(() => null);
  const fileName = body?.fileName ? String(body.fileName) : "";
  if (!fileName) return NextResponse.json({ error: "Falta fileName." }, { status: 400 });
  try {
    await ranuraParaCargar(id, String(body?.ranura ?? ""), permisos, session.userId);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No puede cargar este documento." }, { status: 403 });
  }
  const { extensionesPermitidas } = await getConfiguracionSitio();
  if (!extensionPermitidaEn(fileName, extensionesPermitidas)) {
    return NextResponse.json({ error: mensajeTipoNoPermitidoEn(fileName, extensionesPermitidas) }, { status: 400 });
  }
  const path = buildStoragePath(id, fileName);
  const { token } = await crearUrlSubidaFirmada(path);
  return NextResponse.json({ path, token });
}
