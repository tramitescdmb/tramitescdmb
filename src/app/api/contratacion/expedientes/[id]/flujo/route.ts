import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederContratacion, puedeAdministrarGecon, esSuPropioContrato, MENSAJE_PROPIO_CONTRATO } from "@/lib/permisos";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";
import { usuarioFlujo } from "@/lib/flujos";
import { operarFlujoDeObjeto } from "@/lib/flujos-operar";
import { registrarAccesoDenegadoAccion, datosPeticion } from "@/lib/auditoria-doc";
import { enSegundoPlano } from "@/lib/avisos-correo";
import { alPublicarInvitacion } from "@/lib/gecon-cuenta-dominio";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const volver = new URL(`/contratacion/expedientes/${id}#flujo-trabajo`, req.url);
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (esSuPropioContrato(permisos, { id })) {
    return NextResponse.json({ error: MENSAJE_PROPIO_CONTRATO }, { status: 403 });
  }
  const visible =
    puedeAccederContratacion(permisos) &&
    Boolean(await db.expedienteContractual.findFirst({ where: { AND: [{ id }, construirWhereExpedienteContractual({}, permisos)] }, select: { id: true } }));
  if (!visible) {
    await registrarAccesoDenegadoAccion("Operar flujo de trabajo de contrato", id, session, await headers());
    volver.searchParams.set("error", "No tiene acceso a este expediente.");
    return NextResponse.redirect(volver, { status: 303 });
  }
  const usuario = await usuarioFlujo(session.userId, permisos, "GECON");
  const form = await req.formData();
  const r = await operarFlujoDeObjeto({
    ambito: "CONTRATO",
    objetoId: id,
    form,
    usuario,
    puedeIniciarOCancelar: puedeAdministrarGecon(permisos) || permisos.asignadoExpedientes.has(id),
    ip: datosPeticion(await headers()).ip,
  });
  // Publicada la invitación a presentar propuesta: cuenta de dominio del oferente a la Mesa de Ayuda y aviso al oferente.
  if ("ok" in r && form.get("accion") === "avanzar") enSegundoPlano(() => alPublicarInvitacion(id, session.userId));
  if ("ok" in r) volver.searchParams.set("ok", r.ok);
  else volver.searchParams.set("error", r.error);
  return NextResponse.redirect(volver, { status: 303 });
}
