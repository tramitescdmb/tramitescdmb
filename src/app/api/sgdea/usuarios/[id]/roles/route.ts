import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { guardarPerfilesDeUsuario, type Excepcion } from "@/lib/perfiles-usuario";
import { fusionarRolesDeModulo } from "@/lib/roles-por-modulo";
import { registrarAuditoria } from "@/lib/auditoria";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";

/** Roles del SGDEA de un usuario. Solo cambia perfiles y excepciones del SGDEA; los de otros módulos se conservan. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session || !puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    return NextResponse.json({ error: "Solo el administrador del SGDEA asigna estos roles." }, { status: 403 });
  }
  const usuario = await db.usuario.findUnique({ where: { id }, select: { nombre: true } });
  if (!usuario) return NextResponse.json({ error: "El usuario no existe." }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const pedidosIds = Array.isArray(body.perfilIds) ? body.perfilIds.map(String) : [];
  const pedidasExcepciones = (Array.isArray(body.excepciones) ? body.excepciones : []).map((e) => {
    const x = e as Record<string, unknown>;
    return {
      funcionalidad: String(x.funcionalidad ?? ""),
      tipo: x.tipo === "QUITAR" ? "QUITAR" : "CONCEDER",
      acciones: Array.isArray(x.acciones) ? x.acciones.map(String) : [],
      motivo: String(x.motivo ?? "").trim() || null,
    } as Excepcion;
  });

  const [perfiles, actuales, actualesExc] = await Promise.all([
    db.perfil.findMany({ select: { id: true, modulo: true, nombre: true } }),
    db.usuarioPerfil.findMany({ where: { usuarioId: id }, select: { perfilId: true } }),
    db.excepcionPermisoUsuario.findMany({ where: { usuarioId: id } }),
  ]);
  const moduloDePerfil = new Map(perfiles.map((p) => [p.id, p.modulo]));
  const { perfilIds, excepciones } = fusionarRolesDeModulo({
    modulo: "SGDEA",
    moduloDePerfil,
    actualesIds: actuales.map((a) => a.perfilId),
    actualesExcepciones: actualesExc.map((e) => ({ funcionalidad: e.funcionalidad, tipo: e.tipo, acciones: e.acciones as Excepcion["acciones"], motivo: e.motivo })),
    pedidosIds,
    pedidasExcepciones,
  });

  try {
    await guardarPerfilesDeUsuario(id, perfilIds, excepciones);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudieron guardar los roles." }, { status: 400 });
  }
  const nombreDe = new Map(perfiles.map((p) => [p.id, p.nombre]));
  const rolesSgdea = perfilIds.filter((p) => moduloDePerfil.get(p) === "SGDEA").map((p) => nombreDe.get(p) ?? p);
  const nExc = excepciones.filter((e) => e.funcionalidad.startsWith("sgdea.")).length;
  const detalle = `Roles del SGDEA de ${usuario.nombre}: ${rolesSgdea.join(", ") || "ninguno"}${nExc ? ` · ${nExc} excepción(es)` : ""}`.slice(0, 4000);
  const { ip, userAgent } = datosPeticion(req.headers);
  await Promise.all([
    registrarAuditoria({ tipo: "USUARIO_ACTUALIZADO", descripcion: detalle, usuarioId: session.userId }),
    registrarAuditoriaDoc({ entidad: "Usuario", entidadId: id, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }),
  ]);
  return NextResponse.json({ ok: true });
}
