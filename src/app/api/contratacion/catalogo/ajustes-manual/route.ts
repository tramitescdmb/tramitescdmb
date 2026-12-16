import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarCatalogoContratacion } from "@/lib/permisos";
import { TAG_CATALOGO_REQUISITOS } from "@/lib/contratacion";
import { registrarAuditoria } from "@/lib/auditoria";
import { aplicarAjustesManual, planAjustesManualActual } from "@/lib/gecon-ajustes-manual";

async function autorizado() {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarCatalogoContratacion(permisos)) {
    return { error: NextResponse.json({ error: "No tiene permiso para modificar el catálogo de requisitos." }, { status: 403 }) };
  }
  return { session };
}

/** Vista previa: qué requisitos pasarían a Precontractual y con cuántos documentos, sin guardar nada. */
export async function GET() {
  const a = await autorizado();
  if (a.error) return a.error;
  return NextResponse.json(await planAjustesManualActual());
}

/** Pasa a Precontractual los requisitos de ejecución (RP y designación del supervisor) con sus documentos. */
export async function POST() {
  const a = await autorizado();
  if (a.error) return a.error;
  try {
    const r = await aplicarAjustesManual();
    revalidateTag(TAG_CATALOGO_REQUISITOS, { expire: 0 });
    if (r.requisitos > 0) {
      await registrarAuditoria({
        tipo: "CONFIGURACION_ACTUALIZADA",
        descripcion: `${a.session.nombre} pasó a la etapa precontractual ${r.requisitos} requisito(s) de ejecución del catálogo de GECON (registro presupuestal y designación del supervisor, Manual A-BS-MA01 num. 6.2.7.7), con ${r.documentos} documento(s) ya cargado(s).`,
        usuarioId: a.session.userId,
      });
    }
    return NextResponse.json(r);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo actualizar el catálogo." }, { status: 400 });
  }
}
