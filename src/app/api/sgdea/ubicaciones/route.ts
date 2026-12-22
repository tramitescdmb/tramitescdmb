import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { alternarUbicacion, buscarUbicaciones, crearUbicacion, editarUbicacion, eliminarUbicacion } from "@/lib/ubicaciones-archivo";

export const runtime = "nodejs";

/** Búsqueda de lugares del armario para los selectores («Estante 3», «Caja 12»…). */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeAccederCorrespondencia(await obtenerPermisosUsuario(session.userId))) return NextResponse.json({ error: "Sin acceso." }, { status: 403 });
  return NextResponse.json({ ubicaciones: await buscarUbicaciones(req.nextUrl.searchParams.get("q") ?? "") });
}

/** Acciones de la pantalla «Armario de archivo»: crear, editar, activar o desactivar y quitar lugares. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/ubicaciones", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoAccion("administrar el armario de archivo", "ubicaciones", session, req.headers);
    return salir("error", "Solo el administrador de archivo gestiona el armario.");
  }
  const { ip, userAgent } = datosPeticion(req.headers);
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");
  const id = texto("id");
  const auditar = (entidadId: string, detalle: string) =>
    registrarAuditoriaDoc({ entidad: "UbicacionArchivo", entidadId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

  try {
    if (accion === "crear") {
      const u = await crearUbicacion({ tipo: texto("tipo"), nombre: texto("nombre"), codigo: texto("codigo"), parentId: texto("parentId") || null, observaciones: texto("observaciones") });
      await auditar(u.id, `Creó el lugar de archivo «${u.ruta}»`);
      return salir("ok", `Creado «${u.ruta}».`);
    }
    if (accion === "editar") {
      const ruta = await editarUbicacion(id, { nombre: texto("nombre"), codigo: texto("codigo"), observaciones: texto("observaciones") });
      await auditar(id, `Ajustó el lugar de archivo «${ruta}»`);
      return salir("ok", `Actualizado «${ruta}».`);
    }
    if (accion === "alternar") {
      const r = await alternarUbicacion(id);
      await auditar(id, `${r.activa ? "Activó" : "Desactivó"} el lugar de archivo «${r.ruta}»`);
      return salir("ok", `«${r.ruta}» ${r.activa ? "activado" : "desactivado"}.`);
    }
    if (accion === "eliminar") {
      const ruta = await eliminarUbicacion(id);
      await auditar(id, `Quitó el lugar de archivo «${ruta}»`);
      return salir("ok", `Se quitó «${ruta}».`);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
