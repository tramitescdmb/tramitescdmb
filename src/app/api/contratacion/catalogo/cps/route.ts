import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarCatalogoContratacion } from "@/lib/permisos";
import { TAG_CATALOGO_REQUISITOS } from "@/lib/contratacion";
import { registrarAuditoria } from "@/lib/auditoria";
import { aplicarCatalogoCps, planCatalogoCpsActual } from "@/lib/gecon-catalogo-cps";

async function autorizado() {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarCatalogoContratacion(permisos)) {
    return { error: NextResponse.json({ error: "No tiene permiso para modificar el catálogo de requisitos." }, { status: 403 }) };
  }
  return { session };
}

/** Vista previa: qué agregaría y qué marcaría, sin guardar nada. */
export async function GET() {
  const a = await autorizado();
  if (a.error) return a.error;
  return NextResponse.json(await planCatalogoCpsActual());
}

/** Agrega al catálogo los documentos del A-BS-FO80 que faltan para CD-CPS. */
export async function POST() {
  const a = await autorizado();
  if (a.error) return a.error;
  try {
    const r = await aplicarCatalogoCps();
    revalidateTag(TAG_CATALOGO_REQUISITOS, { expire: 0 });
    if (r.creados + r.marcados > 0) {
      await registrarAuditoria({
        tipo: "CONFIGURACION_ACTUALIZADA",
        descripcion: `${a.session.nombre} agregó al catálogo de GECON ${r.creados} documento(s) del A-BS-FO80 para CD-CPS y dejó ${r.marcados} requisito(s) de contratación directa solo para CD-CPS.`,
        usuarioId: a.session.userId,
      });
    }
    return NextResponse.json(r);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo actualizar el catálogo." }, { status: 400 });
  }
}
