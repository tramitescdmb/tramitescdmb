import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos } from "@/lib/memorandos";
import { autorPuedeEditar, leerDatosBorrador, oficinaParaBorradores, TEXTO_SIN_OFICINA_BORRADOR } from "@/lib/memorandos-borradores";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";

/**
 * Guarda el borrador de memorando de quien lo proyecta (crea uno nuevo o actualiza el suyo) y, con
 * accion «revision», lo pasa a quien firma memorandos en su oficina. Lo puede hacer cualquier persona
 * asignada a una oficina, funcionario o contratista, sin importar su rol.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) return NextResponse.json({ error: "No tiene acceso al módulo de memorandos." }, { status: 403 });

  const datos = leerDatosBorrador(body.datos);
  const revision = body.accion === "revision";
  if (revision && (!datos.asunto.trim() || !datos.contenido.trim())) {
    return NextResponse.json({ error: "Escriba el asunto y el cuerpo antes de enviarlo a revisión." }, { status: 400 });
  }
  const estado = revision ? ("EN_REVISION" as const) : ("EDICION" as const);
  const marca = revision ? { enviadoARevisionEn: new Date() } : {};
  const id = body.id ? String(body.id) : null;

  let borrador: { id: string; dependenciaOrigenId: string };
  if (id) {
    const actual = await db.borradorMemorando.findUnique({ where: { id }, select: { id: true, autorId: true, estado: true, dependenciaOrigenId: true } });
    if (!actual || actual.autorId !== session.userId) return NextResponse.json({ error: "El borrador no existe o no es suyo." }, { status: 404 });
    if (!autorPuedeEditar(actual)) return NextResponse.json({ error: "El borrador está en revisión o ya se cerró: no se puede modificar." }, { status: 409 });
    // Se mantiene la nota de devolución mientras se corrige; se limpia al volver a enviarlo a revisión.
    borrador = await db.borradorMemorando.update({
      where: { id },
      data: { datos, estado: revision ? estado : actual.estado, avisoAutor: false, ...(revision ? { nota: null } : {}), ...marca },
      select: { id: true, dependenciaOrigenId: true },
    });
  } else {
    const oficina = await oficinaParaBorradores(session.userId);
    if (!oficina) return NextResponse.json({ error: TEXTO_SIN_OFICINA_BORRADOR }, { status: 403 });
    borrador = await db.borradorMemorando.create({
      data: { autorId: session.userId, dependenciaOrigenId: oficina, datos, estado, ...marca },
      select: { id: true, dependenciaOrigenId: true },
    });
  }

  if (revision) {
    const { ip, userAgent } = datosPeticion(req.headers);
    await registrarAuditoriaDoc({
      entidad: "BorradorMemorando",
      entidadId: borrador.id,
      accion: "MODIFICA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `${session.nombre} pasó a revisión el borrador de memorando — ${datos.asunto.slice(0, 200)}`,
    });
  }
  return NextResponse.json({ id: borrador.id, estado });
}
