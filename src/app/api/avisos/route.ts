import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, enMenu, obtenerPermisosUsuario, puedeAccederContratacion, puedeAccederCorrespondencia, puedeAccederFirmasTramite, puedePlanearVisitas } from "@/lib/permisos";
import { contarPendientesBuzonContratacion, contarPendientesBuzonTramite, contarRechazosPorAtender } from "@/lib/solicitudes-firma";
import { contarNoLeidas } from "@/lib/notificaciones";
import { contarAlertasVisitasPropias } from "@/lib/pendientes-visitas";
import { contarInformesPorRadicarPropios, requisitosPorCargarPropios } from "@/lib/contratacion-panel";
import { resumenPasosACargo, usuarioFlujo } from "@/lib/flujos";
import type { ModuloFlujo } from "@/lib/flujos-modulos";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { conceptosDevueltosA, conceptosPorRevisar } from "@/lib/revision-concepto";
import { contarMemorandos, contextoMemorandos } from "@/lib/memorandos";
import { contarPendientesBuzonSgdea } from "@/lib/firmas-sgdea";
import { contarBorradores } from "@/lib/memorandos-borradores";
import { DIAS_ESPERA_AVISO, listarFirmasEnEspera } from "@/lib/firmas-en-espera";

type Aviso = { clave: string; titulo: string; detalle?: string; href: string; alerta: boolean; cantidad: number; modulo: "TRAMITES" | "SGDEA" | "GECON" | "MEMORANDOS" };

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const avisos: Aviso[] = [];
  const calendario = await getCalendarioLaboral();
  const pasosDeFlujo = (modulo: ModuloFlujo) => usuarioFlujo(session.userId, permisos, modulo).then((u) => resumenPasosACargo(u, modulo, calendario));
  const avisarPasos = (r: { total: number; vencidos: number }, clave: string, href: string, modulo: Aviso["modulo"]) => {
    if (r.total === 0) return;
    avisos.push({
      clave,
      titulo: `${r.total} paso(s) de flujo de trabajo a su cargo`,
      detalle: r.vencidos > 0 ? `${r.vencidos} con el término vencido` : undefined,
      href,
      alerta: true,
      cantidad: r.total,
      modulo,
    });
  };

  const ctxMemos = await contextoMemorandos(session.userId, permisos);
  if (ctxMemos.acceso && enMenu(permisos, "MEMORANDOS")) {
    const memos = await contarMemorandos(ctxMemos);
    if (memos.porFirmar > 0) {
      avisos.push({
        clave: "memos-firmar",
        titulo: `${memos.porFirmar} memorando(s) por firmar`,
        detalle: "Usted aparece como quien proyectó o revisó",
        href: "/memorandos?vista=por-firmar",
        alerta: true,
        cantidad: memos.porFirmar, modulo: "MEMORANDOS",
      });
    }
    if (memos.porResponder > 0) {
      avisos.push({
        clave: "memos-responder",
        titulo: `${memos.porResponder} memorando(s) por responder`,
        detalle: memos.vencidos > 0 ? `${memos.vencidos} con plazo vencido` : "Dentro del plazo",
        href: "/memorandos?vista=por-responder",
        alerta: memos.vencidos > 0,
        cantidad: memos.porResponder, modulo: "MEMORANDOS",
      });
    }
    if (memos.sinLeer > 0) {
      avisos.push({
        clave: "memos-sin-leer",
        titulo: `${memos.sinLeer} memorando(s) sin leer`,
        href: "/memorandos?vista=sin-leer",
        alerta: false,
        cantidad: memos.sinLeer, modulo: "MEMORANDOS",
      });
    }
  }

  if (ctxMemos.acceso && enMenu(permisos, "MEMORANDOS")) {
    // Borradores de memorando: quien firma ve los que esperan revisión; quien los proyectó, los devueltos y los ya enviados.
    const b = await contarBorradores(session.userId, ctxMemos);
    if (b.porRevisar > 0) {
      avisos.push({ clave: "memos-borradores-revisar", titulo: `${b.porRevisar} borrador(es) de memorando por revisar`, detalle: "Corríjalos, devuélvalos o fírmelos y envíelos", href: "/memorandos/borradores", alerta: true, cantidad: b.porRevisar, modulo: "MEMORANDOS" });
    }
    if (b.devueltos > 0) {
      avisos.push({ clave: "memos-borradores-devueltos", titulo: `${b.devueltos} borrador(es) de memorando devuelto(s) para corregir`, detalle: "Lea la nota de quien lo revisó", href: "/memorandos/borradores", alerta: true, cantidad: b.devueltos, modulo: "MEMORANDOS" });
    }
    if (b.enviados > 0) {
      avisos.push({ clave: "memos-borradores-enviados", titulo: `${b.enviados} borrador(es) suyo(s) ya firmado(s) y enviado(s)`, href: "/memorandos/borradores", alerta: false, cantidad: b.enviados, modulo: "MEMORANDOS" });
    }
  }

  if (puedeAccederCorrespondencia(permisos) && enMenu(permisos, "SGDEA")) {
    const [firmas, pasosFlujo] = await Promise.all([
      contarPendientesBuzonSgdea(session.userId),
      pasosDeFlujo("SGDEA"),
    ]);
    avisarPasos(pasosFlujo, "flujos-sgdea", "/correspondencia/flujos-a-cargo", "SGDEA");
    if (firmas.total > firmas.listos) {
      const n = firmas.total - firmas.listos;
      avisos.push({ clave: "firmas-sgdea-espera", titulo: `${n} firma(s) del SGDEA en espera de otro firmante`, detalle: "Le llegará el aviso cuando sea su turno", href: "/correspondencia/buzon", alerta: false, cantidad: n, modulo: "SGDEA" });
    }
    if (firmas.listos > 0) {
      avisos.push({
        clave: "firmas-sgdea",
        titulo: `${firmas.listos} documento(s) del SGDEA para firmar`,
        href: "/correspondencia/buzon",
        alerta: true,
        cantidad: firmas.listos, modulo: "SGDEA",
      });
    }
  }

  if (permisos.modulos.has("TRAMITES") && enMenu(permisos, "TRAMITES")) {
    const firmasTramite = puedeAccederFirmasTramite(permisos);
    const [firmas, rechazos, buzon, visitas, porRevisar, devueltos, pasosFlujo, vitalNuevas, solicitudesEnLinea] = await Promise.all([
      firmasTramite ? contarPendientesBuzonTramite(session.userId) : null,
      firmasTramite ? contarRechazosPorAtender(session.userId, false, "documentoExpediente") : 0,
      contarNoLeidas(session.userId),
      contarAlertasVisitasPropias(session.userId),
      puedePlanearVisitas(permisos) ? conceptosPorRevisar(permisos).then((l) => l.length) : 0,
      conceptosDevueltosA(session.userId).then((l) => l.length),
      pasosDeFlujo("TRAMITES"),
      db.notificacion.count({ where: { usuarioId: session.userId, tipo: "VITAL_NUEVA", resueltaEn: null } }),
      db.notificacion.count({ where: { usuarioId: session.userId, tipo: "SOLICITUD_AMBIENTAL_NUEVA", resueltaEn: null, leidaEn: null } }),
    ]);
    avisarPasos(pasosFlujo, "flujos-tramites", "/tramites-ambientales#pasos-flujo", "TRAMITES");
    if (porRevisar > 0) {
      avisos.push({ clave: "conceptos-revision", titulo: `${porRevisar} concepto(s) técnico(s) por revisar`, href: "/planeador/conceptos", alerta: true, cantidad: porRevisar, modulo: "TRAMITES" });
    }
    if (devueltos > 0) {
      avisos.push({ clave: "conceptos-devueltos", titulo: `${devueltos} concepto(s) devuelto(s) para corrección`, href: "/planeador/conceptos", alerta: true, cantidad: devueltos, modulo: "TRAMITES" });
    }
    if (firmas && firmas.total > firmas.listos) {
      const n = firmas.total - firmas.listos;
      avisos.push({ clave: "firmas-tramites-espera", titulo: `${n} firma(s) de trámites en espera de otro firmante`, detalle: "Le llegará el aviso cuando sea su turno", href: "/firmas/buzon", alerta: false, cantidad: n, modulo: "TRAMITES" });
    }
    if (firmas && firmas.listos > 0) {
      avisos.push({ clave: "firmas-tramites", titulo: `${firmas.listos} documento(s) de trámites para firmar`, href: "/firmas/buzon", alerta: true, cantidad: firmas.listos, modulo: "TRAMITES" });
    }
    if (rechazos > 0) {
      avisos.push({ clave: "rechazos-tramites", titulo: `${rechazos} firma(s) rechazada(s) en trámites`, detalle: "Documentos que usted cargó o envió a firma", href: "/firmas/rechazos", alerta: true, cantidad: rechazos, modulo: "TRAMITES" });
    }
    if (visitas > 0) {
      avisos.push({ clave: "visitas-propias", titulo: `${visitas} visita(s) técnica(s) por realizar o registrar`, href: "/planeador", alerta: true, cantidad: visitas, modulo: "TRAMITES" });
    }
    if (vitalNuevas > 0) {
      avisos.push({
        clave: "vital-nuevas",
        titulo: vitalNuevas === 1 ? "Tiene una nueva solicitud de VITAL" : `Tiene ${vitalNuevas} nuevas solicitudes de VITAL`,
        detalle: vitalNuevas === 1 ? "Revise si es procedente convertirla en trámite" : "Revise si es procedente convertirlas en trámite",
        href: "/vital?gestion=nuevas",
        alerta: true,
        cantidad: vitalNuevas,
        modulo: "TRAMITES",
      });
    }
    if (solicitudesEnLinea > 0) {
      avisos.push({
        clave: "solicitudes-ambientales-en-linea",
        titulo: solicitudesEnLinea === 1 ? "Tiene una nueva solicitud ambiental en línea" : `Tiene ${solicitudesEnLinea} nuevas solicitudes ambientales en línea`,
        detalle: "Radicadas por los solicitantes desde la vista pública",
        href: "/planeador/buzon",
        alerta: true,
        cantidad: solicitudesEnLinea,
        modulo: "TRAMITES",
      });
    }
    if (buzon > 0) {
      avisos.push({ clave: "buzon-planeador", titulo: `${buzon} aviso(s) del planeador sin leer`, href: "/planeador/buzon", alerta: false, cantidad: buzon, modulo: "TRAMITES" });
    }
  }

  if (permisos.modulos.has("GECON") && enMenu(permisos, "GECON") && puedeAccederContratacion(permisos)) {
    const [firmas, rechazos, informes, porCargar, pasosFlujo] = await Promise.all([
      contarPendientesBuzonContratacion(session.userId),
      contarRechazosPorAtender(session.userId, false, "documentoContrato"),
      contarInformesPorRadicarPropios(permisos),
      requisitosPorCargarPropios(permisos).then((l) => l.reduce((n, r) => n + r.requisitos.length, 0)),
      pasosDeFlujo("GECON"),
    ]);
    avisarPasos(pasosFlujo, "flujos-gecon", "/contratacion/panel#pasos-flujo", "GECON");
    if (porCargar > 0) {
      avisos.push({ clave: "requisitos-gecon", titulo: `${porCargar} requisito(s) por cargar en sus contratos`, detalle: "Etapa actual de los contratos asignados o que supervisa", href: "/contratacion/panel#requisitos", alerta: false, cantidad: porCargar, modulo: "GECON" });
    }
    if (informes > 0) {
      avisos.push({ clave: "informes-gecon", titulo: `${informes} informe(s) de supervisión por radicar`, detalle: "De sus contratos o de los que supervisa", href: "/contratacion/panel#informes", alerta: true, cantidad: informes, modulo: "GECON" });
    }
    if (firmas.total > firmas.listos) {
      const n = firmas.total - firmas.listos;
      avisos.push({ clave: "firmas-gecon-espera", titulo: `${n} firma(s) de GECON en espera de otro firmante`, detalle: "Le llegará el aviso cuando sea su turno", href: "/contratacion/buzon", alerta: false, cantidad: n, modulo: "GECON" });
    }
    if (firmas.listos > 0) {
      avisos.push({ clave: "firmas-gecon", titulo: `${firmas.listos} documento(s) de GECON para firmar`, href: "/contratacion/mis-firmas", alerta: true, cantidad: firmas.listos, modulo: "GECON" });
    }
    if (rechazos > 0) {
      avisos.push({ clave: "rechazos-gecon", titulo: `${rechazos} firma(s) rechazada(s) en GECON`, detalle: "Documentos que usted cargó", href: "/contratacion/rechazos-firma", alerta: true, cantidad: rechazos, modulo: "GECON" });
    }
  }

  // Documentos que el usuario envió a firma o ya firmó y que llevan días esperando a otra persona.
  const enEspera = await listarFirmasEnEspera(session.userId, { minDias: DIAS_ESPERA_AVISO }).catch(() => []);
  for (const modulo of ["TRAMITES", "GECON", "SGDEA"] as const) {
    const delModulo = enEspera.filter((f) => f.modulo === modulo);
    if (delModulo.length === 0) continue;
    const nombres = [...new Set(delModulo.map((f) => f.pendiente))];
    avisos.push({
      clave: `firmas-en-espera-${modulo.toLowerCase()}`,
      titulo: delModulo.length === 1 ? `${delModulo[0]!.pendiente} no ha firmado un documento suyo` : `${delModulo.length} documento(s) suyos esperan la firma de otra persona`,
      detalle: `Hace ${DIAS_ESPERA_AVISO} días o más · ${nombres.slice(0, 3).join(", ")}${nombres.length > 3 ? "…" : ""}`,
      href: "/firmas-en-espera",
      alerta: true,
      cantidad: delModulo.length,
      modulo,
    });
  }

  return NextResponse.json({ avisos });
}
