import { NextRequest, NextResponse } from "next/server";
import { whereAccesoSgdea } from "@/lib/sgdea-usuarios";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeDistribuir, puedeSubdistribuirInternamente } from "@/lib/permisos";
import { registrarAuditoriaDoc, datosPeticion, registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { contextoMemorandos } from "@/lib/memorandos";

const ESTADOS_CERRADOS = ["RESPONDIDA", "ARCHIVADA", "ANULADA", "TRASLADADA_TRAMITE"];
const ETIQUETA_ESTADO_MIN: Record<string, string> = { RESPONDIDA: "respondida", ARCHIVADA: "archivada", ANULADA: "anulada", TRASLADADA_TRAMITE: "trasladada a trámite ambiental" };

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const volver = new URL(`/correspondencia/${id}`, req.url);
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const form = await req.formData();
  const dependenciaId = String(form.get("dependenciaId") || "") || null;
  const usuarioIds = [...new Set(form.getAll("usuarioId").map((v) => String(v)).filter(Boolean))];
  const instrucciones = String(form.get("instrucciones") || "").trim() || null;
  const terminoRaw = Number(form.get("termino"));
  const termino = Number.isFinite(terminoRaw) && terminoRaw > 0 ? Math.floor(terminoRaw) : null;
  const sumar = form.get("sumar") === "on";

  const comunicacion = await db.comunicacion.findUnique({
    where: { id },
    select: {
      id: true,
      radicado: true,
      estado: true,
      tipo: true,
      dependenciaDestinoId: true,
      distribuciones: { where: { activa: true }, select: { id: true, usuarioId: true, dependenciaId: true } },
    },
  });
  if (!comunicacion) {
    volver.searchParams.set("error", "La comunicación no existe.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const esReparoCentralizado = puedeDistribuir(permisos);
  const ctxMemo = comunicacion.tipo === "INTERNA" ? await contextoMemorandos(session.userId, permisos) : null;
  const esSubdistribucion =
    !esReparoCentralizado &&
    (puedeSubdistribuirInternamente(permisos, session.userId, comunicacion, comunicacion.distribuciones) ||
      Boolean(ctxMemo?.firmante && ctxMemo.dependenciaId && ctxMemo.dependenciaId === comunicacion.dependenciaDestinoId));
  if (!esReparoCentralizado && !esSubdistribucion) {
    await registrarAccesoDenegadoAccion("distribuir la comunicación", id, session, req.headers);
    volver.searchParams.set("error", "No tiene permiso para repartir esta comunicación.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  if (esSubdistribucion && dependenciaId && dependenciaId !== permisos.dependenciaId) {
    volver.searchParams.set("error", "Solo puede redistribuir dentro de su propia dependencia.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  if (ESTADOS_CERRADOS.includes(comunicacion.estado)) {
    volver.searchParams.set("error", `No se puede distribuir: ${comunicacion.radicado} ya quedó ${ETIQUETA_ESTADO_MIN[comunicacion.estado] ?? comunicacion.estado.toLowerCase()}.`);
    return NextResponse.redirect(volver, { status: 303 });
  }
  if (!dependenciaId && usuarioIds.length === 0) {
    volver.searchParams.set("error", "Elija al menos una dependencia o un funcionario.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const [dependencia, usuarios] = await Promise.all([
    dependenciaId ? db.dependencia.findUnique({ where: { id: dependenciaId }, select: { nombre: true } }) : null,
    usuarioIds.length
      ? db.usuario.findMany({
          where: { id: { in: usuarioIds } },
          select: { id: true, nombre: true, activo: true, rol: true, rolCorrespondencia: true, dependenciaId: true },
        })
      : [],
  ]);

  if (dependenciaId && !dependencia) {
    volver.searchParams.set("error", "La dependencia elegida no existe.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  if (esSubdistribucion) {
    const fueraDeOficina = usuarios.filter((u) => u.dependenciaId !== permisos.dependenciaId);
    if (fueraDeOficina.length > 0) {
      volver.searchParams.set("error", "Solo puede redistribuir a colaboradores de su propia dependencia.");
      return NextResponse.redirect(volver, { status: 303 });
    }
  }
  const conAcceso = new Set(
    (await db.usuario.findMany({ where: { id: { in: usuarios.map((u) => u.id) }, AND: [await whereAccesoSgdea()] }, select: { id: true } })).map((u) => u.id)
  );
  const sinAcceso = usuarios.filter((u) => u.activo && !conAcceso.has(u.id));
  if (sinAcceso.length > 0) {
    volver.searchParams.set(
      "error",
      `${sinAcceso.map((u) => u.nombre).join(", ")} no tiene${sinAcceso.length > 1 ? "n" : ""} acceso al módulo de correspondencia — asígnele antes un rol desde Usuarios.`,
    );
    return NextResponse.redirect(volver, { status: 303 });
  }
  if (usuarioIds.length > 0 && usuarios.length !== usuarioIds.length) {
    volver.searchParams.set("error", "Alguno de los funcionarios elegidos no existe.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const yaVigentes = new Set(comunicacion.distribuciones.map((d) => d.usuarioId).filter(Boolean));
  const yaSoloDependencia = comunicacion.distribuciones.some((d) => !d.usuarioId && d.dependenciaId === dependenciaId);
  const nuevosUsuarios = usuarioIds.filter((uid) => !(sumar && yaVigentes.has(uid)));
  if (sumar && nuevosUsuarios.length === 0 && (!dependenciaId || yaSoloDependencia)) {
    volver.searchParams.set("error", "Esos destinatarios ya están en el reparto vigente.");
    return NextResponse.redirect(volver, { status: 303 });
  }

  const filasNuevas =
    nuevosUsuarios.length > 0
      ? nuevosUsuarios.map((uid) => ({ comunicacionId: id, dependenciaId, usuarioId: uid, instrucciones, termino, asignadoPorId: session.userId }))
      : [{ comunicacionId: id, dependenciaId, usuarioId: null, instrucciones, termino, asignadoPorId: session.userId }];

  await db.$transaction([
    ...(sumar ? [] : [db.distribucion.updateMany({ where: { comunicacionId: id, activa: true }, data: { activa: false } })]),
    db.distribucion.createMany({ data: filasNuevas }),
    db.comunicacion.update({
      where: { id },
      data: { estado: "ASIGNADA", ...(dependenciaId ? { dependenciaDestinoId: dependenciaId } : {}) },
    }),
  ]);

  const nombresUsuarios = usuarios.filter((u) => nuevosUsuarios.includes(u.id)).map((u) => u.nombre);
  const destino = [dependencia?.nombre, nombresUsuarios.join(", ") || null].filter(Boolean).join(" · ");
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "Comunicacion",
    entidadId: id,
    accion: "DISTRIBUYE",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `${sumar ? "Sumó al reparto de" : "Distribuyó"} ${comunicacion.radicado}: ${destino}${termino ? ` (término ${termino} días)` : ""}`,
  });

  volver.searchParams.set("ok", `${sumar ? "Añadido al reparto" : "Distribuida"}: ${destino}.`);
  return NextResponse.redirect(volver, { status: 303 });
}
