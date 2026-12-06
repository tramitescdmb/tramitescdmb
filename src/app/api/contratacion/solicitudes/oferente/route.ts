import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { puedeCrearSolicitudContrato } from "@/lib/gecon-solicitud";
import { documentoValido } from "@/lib/secop-contratista";
import { buscarOferentePorDocumento } from "@/lib/gecon-oferente-buscar";

/** Solicitud de prestación de servicios: nombre y correo del oferente por su documento (GECON o SECOP II). Solo lectura. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeCrearSolicitudContrato(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "Solo la Unidad Gestora consulta el oferente de una solicitud." }, { status: 403 });
  }
  const documento = documentoValido(req.nextUrl.searchParams.get("doc") ?? "");
  if (!documento) return NextResponse.json({ error: "Escriba el documento del oferente, solo números." }, { status: 400 });
  return NextResponse.json(await buscarOferentePorDocumento(documento));
}
