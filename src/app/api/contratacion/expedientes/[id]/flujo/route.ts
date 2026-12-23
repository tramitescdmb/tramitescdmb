import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederContratacion, puedeAdministrarGecon, esSuPropioContrato, MENSAJE_PROPIO_CONTRATO } from "@/lib/permisos";
import { construirWhereExpedienteContractual, sincronizarExpedienteSecop } from "@/lib/contratacion";
import { esNumeroProcesoSecop, esTransicionContratoEnSecop, MENSAJE_FALTA_PROCESO_SECOP } from "@/lib/gecon-secop-enlace";
import { usuarioFlujo } from "@/lib/flujos";
import { operarFlujoDeObjeto } from "@/lib/flujos-operar";
import { registrarAccesoDenegadoAccion, datosPeticion } from "@/lib/auditoria-doc";
import { enSegundoPlano } from "@/lib/avisos-correo";
import { alPublicarInvitacion } from "@/lib/gecon-cuenta-dominio";
import { avisarSiPropuestaDevuelta } from "@/lib/gecon-propuesta-avisos";
import { avisarPasoAsignado } from "@/lib/flujos-avisos";
import { alAsignarAbogadoDePropuesta, esTransicionDeEnvio, MENSAJE_ENVIO_SOLO_OFERENTE } from "@/lib/gecon-propuesta";
import { esEtiquetaDocumentacionValidada, mensajeFaltaValidar, sinValidarDeLaUnidadGestora } from "@/lib/gecon-validar-documentacion";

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
  // «Propuesta enviada» (pasos 14 y 15) solo la da el oferente desde su portal: así queda la constancia de aceptación.
  if (form.get("accion") === "avanzar" && (await esTransicionDeEnvio(String(form.get("transicionId") || "")))) {
    volver.searchParams.set("error", MENSAJE_ENVIO_SOLO_OFERENTE);
    return NextResponse.redirect(volver, { status: 303 });
  }
  // «Contrato aceptado y aprobado» (act. 20 a 22): con el N.º de proceso de SECOP II, GECON enlaza el contrato solo.
  let contratoEnSecop = false;
  if (form.get("accion") === "avanzar") {
    const t = await db.transicionPaso.findUnique({ where: { id: String(form.get("transicionId") || "") }, select: { etiqueta: true } });
    // Primer paso del Profesional líder: no avanza con documentos de la Unidad Gestora sin validar (23-dic-2026).
    if (esEtiquetaDocumentacionValidada(t?.etiqueta)) {
      const faltan = await sinValidarDeLaUnidadGestora(id);
      if (faltan.length > 0) {
        volver.searchParams.set("error", mensajeFaltaValidar(faltan));
        return NextResponse.redirect(volver, { status: 303 });
      }
    }
    contratoEnSecop = esTransicionContratoEnSecop(t?.etiqueta);
    if (contratoEnSecop) {
      const e = await db.expedienteContractual.findUnique({ where: { id }, select: { numeroProcesoSecop: true } });
      if (!esNumeroProcesoSecop(e?.numeroProcesoSecop)) {
        volver.searchParams.set("error", MENSAJE_FALTA_PROCESO_SECOP);
        return NextResponse.redirect(volver, { status: 303 });
      }
    }
  }
  const r = await operarFlujoDeObjeto({
    ambito: "CONTRATO",
    objetoId: id,
    form,
    usuario,
    puedeIniciarOCancelar: puedeAdministrarGecon(permisos) || permisos.asignadoExpedientes.has(id),
    ip: datosPeticion(await headers()).ip,
  });
  // Publicada la invitación a presentar propuesta: cuenta de dominio del oferente a la Mesa de Ayuda y aviso al oferente.
  // Devuelta la propuesta al oferente (paso 16): aviso al oferente y a la Unidad Gestora.
  if ("ok" in r && form.get("accion") === "avanzar") {
    enSegundoPlano(() => alPublicarInvitacion(id, session.userId));
    enSegundoPlano(() => avisarSiPropuestaDevuelta(id, session.userId));
  }
  // Paso 15.1: el abogado elegido para verificar la propuesta queda como el personal asignado (atiende 16 a 19).
  if ("ok" in r && (form.get("accion") === "avanzar" || form.get("accion") === "reasignar")) {
    await alAsignarAbogadoDePropuesta(id, session.userId).catch((e) => console.error("[gecon] paso 15.1: no se actualizó el personal asignado", e));
  }
  // Primer intento de enlace con SECOP II; si aún no aparece en los datos abiertos, lo hace el proceso diario.
  if ("ok" in r && contratoEnSecop) {
    enSegundoPlano(() => sincronizarExpedienteSecop(id, session.userId).catch(() => null));
  }
  // Paso 4: correo «Paso de flujo asignado» a quien le llega el paso (después del 15.1, que puede cambiar el personal asignado).
  if ("ok" in r && ["avanzar", "reasignar", "iniciar"].includes(String(form.get("accion")))) {
    avisarPasoAsignado(id, session.userId);
  }
  if ("ok" in r) volver.searchParams.set("ok", r.ok);
  else volver.searchParams.set("error", r.error);
  return NextResponse.redirect(volver, { status: 303 });
}
