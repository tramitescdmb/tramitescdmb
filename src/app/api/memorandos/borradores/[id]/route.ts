import type { AccionAuditoriaDoc } from "@/generated/prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { contextoMemorandos } from "@/lib/memorandos";
import { autorPuedeEditar, puedeRevisarBorrador } from "@/lib/memorandos-borradores";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";

/**
 * Acciones sobre un borrador de memorando:
 * - devolver: quien firma en la oficina lo devuelve a quien lo proyectó con una nota (aviso en la campana).
 * - retirar: quien lo proyectó lo saca de revisión para seguir corrigiéndolo.
 * - descartar: quien lo proyectó lo descarta (no se borra: queda como descartado).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }
  const b = await db.borradorMemorando.findUnique({ where: { id }, select: { id: true, autorId: true, estado: true, dependenciaOrigenId: true, datos: true } });
  if (!b) return NextResponse.json({ error: "El borrador no existe." }, { status: 404 });
  const ctx = await contextoMemorandos(session.userId, await obtenerPermisosUsuario(session.userId));
  if (!ctx.acceso) return NextResponse.json({ error: "No tiene acceso al módulo de memorandos." }, { status: 403 });
  const asunto = String((b.datos as Record<string, unknown> | null)?.asunto ?? "").slice(0, 200);
  const { ip, userAgent } = datosPeticion(req.headers);
  const auditar = (accion: AccionAuditoriaDoc, detalle: string) =>
    registrarAuditoriaDoc({ entidad: "BorradorMemorando", entidadId: b.id, accion, usuarioId: session.userId, ip, userAgent, detalle });

  switch (body.accion) {
    case "devolver": {
      if (!puedeRevisarBorrador(ctx, b)) return NextResponse.json({ error: "Solo quien envía memorandos en esa oficina puede devolver el borrador." }, { status: 403 });
      if (b.estado !== "EN_REVISION") return NextResponse.json({ error: "El borrador ya no está en revisión." }, { status: 409 });
      const nota = String(body.nota ?? "").trim().slice(0, 2000);
      if (!nota) return NextResponse.json({ error: "Escriba la nota con lo que se debe corregir." }, { status: 400 });
      await db.borradorMemorando.update({ where: { id }, data: { estado: "DEVUELTO", nota, revisadoPorId: session.userId, avisoAutor: true } });
      await auditar("DEVUELVE", `${session.nombre} devolvió el borrador de memorando para corregir — ${asunto}`);
      return NextResponse.json({ ok: true });
    }
    case "retirar": {
      if (b.autorId !== session.userId) return NextResponse.json({ error: "Solo quien proyectó el borrador puede retirarlo de revisión." }, { status: 403 });
      if (b.estado !== "EN_REVISION") return NextResponse.json({ error: "El borrador ya no está en revisión." }, { status: 409 });
      await db.borradorMemorando.update({ where: { id }, data: { estado: "EDICION", avisoAutor: false } });
      await auditar("REABRE", `${session.nombre} retiró de revisión su borrador de memorando — ${asunto}`);
      return NextResponse.json({ ok: true });
    }
    case "descartar": {
      if (b.autorId !== session.userId) return NextResponse.json({ error: "Solo quien proyectó el borrador puede descartarlo." }, { status: 403 });
      if (!autorPuedeEditar(b)) return NextResponse.json({ error: "Retire primero el borrador de revisión." }, { status: 409 });
      await db.borradorMemorando.update({ where: { id }, data: { estado: "DESCARTADO", avisoAutor: false } });
      await auditar("ANULA", `${session.nombre} descartó su borrador de memorando — ${asunto}`);
      return NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  }
}
