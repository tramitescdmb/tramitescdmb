import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { consultarAlertas } from "@/lib/gecon-alertas-externas";
import { puedeConsultarAlertas } from "@/lib/gecon-alertas-permiso";
import { documentoValido } from "@/lib/secop-contratista";

/** Sanciones, multas de SECOP, PEP y registro mercantil de una cédula o NIT (datos abiertos). Solo lectura; cada consulta queda en la auditoría. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeConsultarAlertas(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "No tiene permiso para consultar alertas de contratistas." }, { status: 403 });
  }
  const documento = documentoValido(req.nextUrl.searchParams.get("doc") ?? "");
  if (!documento) return NextResponse.json({ error: "Escriba la cédula o el NIT, solo números." }, { status: 400 });

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "AlertasContratista",
    entidadId: documento,
    accion: "LEE",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `GECON: consultó sanciones, multas de SECOP, PEP y registro mercantil del documento ${documento} en datos abiertos`,
  });
  return NextResponse.json(await consultarAlertas(documento), { headers: { "Cache-Control": "no-store" } });
}
