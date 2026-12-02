import { contarMemorandos, contextoMemorandos } from "@/lib/memorandos";
import {
  obtenerPermisosUsuario,
  puedeAccederCorrespondencia,
  enMenu,
  puedeAccederFirmasTramite,
  puedePlanearVisitas,
  type PermisosUsuario,
} from "@/lib/permisos";
import { getPendientes } from "@/lib/pendientes";
import { getPendientesVisitas } from "@/lib/pendientes-visitas";
import { contarPendientesBuzonTramite } from "@/lib/solicitudes-firma";
import { contarPendientesBuzonSgdea } from "@/lib/firmas-sgdea";
import { obtenerPanelMiTrabajo } from "@/lib/correspondencia-panel";
import type { SessionPayload } from "@/lib/auth";

export type TipoAlerta =
  | "informacion"
  | "decision"
  | "visita"
  | "documento"
  | "paso"
  | "firma"
  | "esperaFirma"
  | "sinFirmante"
  | "validar"
  | "informe"
  | "liquidacion"
  | "contratista"
  | "correspondencia"
  | "flujo";

export type ItemAlerta = { titulo: string; detalle?: string; link: string; tipo: TipoAlerta; cantidad?: number };

export type SeccionAlertasModulo = {
  modulo: "TRAMITES" | "SGDEA" | "MEMORANDOS";
  nombre: string;
  /** Total real de pendientes del módulo — puede ser mayor que items.length. */
  total: number;
  items: ItemAlerta[];
  masLink: string;
  masTexto: string;
};

const MAX_ITEMS_POR_SECCION = 100;

/**
 * Agrega, por cada módulo al que el usuario tenga acceso, sus propios pendientes/alertas ya
 * calculados por ese módulo (getPendientes, getPendientesVisitas, obtenerTrabajoPendienteContratacion,
 * obtenerPanelMiTrabajo, los conteos de buzón de firmas) en una forma común {titulo, link}. No
 * recalcula nada: cada módulo sigue siendo dueño de su propia lógica de "qué me corresponde" — esto
 * solo la junta para la landing. Un usuario sin acceso a un módulo simplemente no genera su sección.
 */
export async function obtenerSeccionesAlertas(session: SessionPayload): Promise<SeccionAlertasModulo[]> {
  const permisos = await obtenerPermisosUsuario(session.userId);

  const mostrarTramites = permisos.modulos.has("TRAMITES") && enMenu(permisos, "TRAMITES");
  const mostrarCorrespondencia = puedeAccederCorrespondencia(permisos) && enMenu(permisos, "SGDEA");

  // GECON es una plataforma aparte: sus pendientes se ven en su propio panel, no aquí.
  const [tramites, correspondencia, memorandos] = await Promise.all([
    mostrarTramites ? seccionTramites(session, permisos) : Promise.resolve(null),
    mostrarCorrespondencia ? seccionCorrespondencia(session, permisos) : Promise.resolve(null),
    enMenu(permisos, "MEMORANDOS") ? seccionMemorandos(session, permisos) : Promise.resolve(null),
  ]);

  return [tramites, correspondencia, memorandos].filter((s): s is SeccionAlertasModulo => s !== null);
}

async function seccionTramites(session: SessionPayload, permisos: PermisosUsuario): Promise<SeccionAlertasModulo | null> {
  const [pendientes, visitas, buzon] = await Promise.all([
    getPendientes({ userId: session.userId, rol: session.rol, cargos: session.cargos }),
    getPendientesVisitas({
      userId: session.userId,
      planificador: puedePlanearVisitas(permisos),
      tramitesPermitidos: permisos.esAdmin ? null : Array.from(permisos.tramites.keys()),
    }),
    puedeAccederFirmasTramite(permisos) ? contarPendientesBuzonTramite(session.userId) : Promise.resolve(null),
  ]);

  const items: ItemAlerta[] = [];
  let total = 0;

  for (const d of pendientes?.informacionAdicional ?? []) {
    total++;
    items.push({ titulo: `Información adicional: ${d.numero}`, detalle: `${d.tramiteNombre} · ${d.pasoTitulo}`, link: `/expedientes/${d.expedienteId}`, tipo: "informacion" });
  }
  for (const d of pendientes?.decisiones ?? []) {
    total++;
    items.push({ titulo: `Decisión pendiente: ${d.numero}`, detalle: `${d.tramiteNombre} · ${d.pasoTitulo}`, link: `/expedientes/${d.expedienteId}`, tipo: "decision" });
  }
  for (const v of [...(visitas?.equipoVencidas ?? []), ...(visitas?.porRegistrar ?? []), ...(visitas?.proximas ?? [])]) {
    total++;
    items.push({
      titulo: v.texto,
      detalle: `${v.tramite} · ${v.numero}`,
      link: v.visitaId ? `/expedientes/${v.expedienteId}/visitas/${v.visitaId}` : `/expedientes/${v.expedienteId}`,
      tipo: "visita",
    });
  }
  for (const d of pendientes?.documentos ?? []) {
    total++;
    items.push({ titulo: `Falta documento: ${d.detalle ?? "ver expediente"}`, detalle: `${d.tramiteNombre} · ${d.numero}`, link: `/expedientes/${d.expedienteId}`, tipo: "documento" });
  }
  for (const d of pendientes?.gestionPaso ?? []) {
    total++;
    items.push({ titulo: `Gestionar paso: ${d.numero}`, detalle: `${d.tramiteNombre} · ${d.pasoTitulo}`, link: `/expedientes/${d.expedienteId}`, tipo: "paso" });
  }
  if (buzon && buzon.listos > 0) {
    total += buzon.listos;
    items.push({ titulo: `${buzon.listos} firma(s) lista(s) para firmar`, link: "/firmas/buzon", tipo: "firma", cantidad: buzon.listos });
  }

  return {
    modulo: "TRAMITES",
    nombre: "Trámites ambientales 2.0",
    total,
    items: items.slice(0, MAX_ITEMS_POR_SECCION),
    masLink: "/tramites-ambientales",
    masTexto: "Ver panel de Trámites ambientales",
  };
}


async function seccionCorrespondencia(session: SessionPayload, permisos: PermisosUsuario): Promise<SeccionAlertasModulo | null> {
  const [panel, buzon] = await Promise.all([obtenerPanelMiTrabajo(session.userId, permisos), contarPendientesBuzonSgdea(session.userId)]);

  const items: ItemAlerta[] = [];
  let total = 0;

  for (const c of panel.mis.lista) {
    if (c.tipo === "INTERNA") continue;
    const vencida = Boolean(c.fechaVencimiento && c.fechaVencimiento < new Date());
    if (!c.sinResponder && !vencida) continue;
    total++;
    items.push({
      titulo: `${c.radicado} ${vencida ? "— vencida" : "— por responder"}`,
      detalle: c.asunto.slice(0, 80),
      link: `/correspondencia/${c.id}`,
      tipo: "correspondencia",
    });
  }
  if (buzon.listos > 0) {
    total += buzon.listos;
    items.push({ titulo: `${buzon.listos} firma(s) lista(s) para firmar`, link: "/correspondencia/buzon", tipo: "firma", cantidad: buzon.listos });
  }
  const otros = panel.pendientesProceso + panel.devueltasEsperandoReparto + panel.oficiosSinDespachar + panel.flujosPasoVencido;
  if (otros > 0 && (panel.puedeDistribuir || panel.puedeDespachar)) {
    total += otros;
    items.push({ titulo: `${otros} pendiente(s) de reparto, despacho o flujo`, link: "/correspondencia/panel", tipo: "flujo" });
  }

  return {
    modulo: "SGDEA",
    nombre: "SGDEA CDMB",
    total,
    items: items.slice(0, MAX_ITEMS_POR_SECCION),
    masLink: "/correspondencia/panel",
    masTexto: "Ver pendientes en SGDEA",
  };
}

async function seccionMemorandos(session: SessionPayload, permisos: PermisosUsuario): Promise<SeccionAlertasModulo | null> {
  const ctx = await contextoMemorandos(session.userId, permisos);
  if (!ctx.acceso) return null;
  const memorandos = await contarMemorandos(ctx);
  const items: ItemAlerta[] = [];
  if (memorandos.porFirmar > 0) {
    items.push({ titulo: `${memorandos.porFirmar} memorando(s) por firmar (proyectó / revisó)`, link: "/memorandos?vista=por-firmar", tipo: "correspondencia", cantidad: memorandos.porFirmar });
  }
  if (memorandos.porResponder > 0) {
    items.push({
      titulo: `${memorandos.porResponder} memorando(s) por responder${memorandos.vencidos > 0 ? ` — ${memorandos.vencidos} con plazo vencido` : ""}`,
      link: "/memorandos?vista=por-responder",
      tipo: "correspondencia",
      cantidad: memorandos.porResponder,
    });
  }
  if (memorandos.sinLeer > 0) {
    items.push({ titulo: `${memorandos.sinLeer} memorando(s) sin leer`, link: "/memorandos?vista=sin-leer", tipo: "correspondencia", cantidad: memorandos.sinLeer });
  }
  return {
    modulo: "MEMORANDOS",
    nombre: "Memorandos",
    total: memorandos.porFirmar + memorandos.porResponder + memorandos.sinLeer,
    items,
    masLink: "/memorandos",
    masTexto: "Ver bandeja de memorandos",
  };
}
