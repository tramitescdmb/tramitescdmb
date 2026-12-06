// GECON · Solicitud de contrato de prestación de servicios (CD-CPS, A-BS-PR29).
//
// Antes de radicar a la Oficina de Contratación:
// - la Unidad Gestora carga el RT (A-BS-FO85) y la solicitud de personal idóneo (A-BS-FO86), que firma el jefe, y los
//   documentos del oferente (A-BS-FO80);
// - Talento Humano carga y firma la certificación de personal (A-BS-PR29, act. 2; A-BS-FO80, n.º 6);
// - Banco de Programas y Proyectos carga su certificación, solo si es un proyecto de inversión.
// Cada uno carga lo suyo sin esperar a los demás. Se radica cuando está todo; Contratación valida después.
//
// Aquí van las reglas sin base de datos, para poder probarlas.

import type { EstadoSolicitudContrato, EstadoValidacionDocumentoContrato } from "@/generated/prisma/client";
import {
  dependenciasDeJefe,
  dependenciasDeUnidad,
  geconPuedeCargarDocumentos,
  tieneRolContratacion,
  veContratosDeSuDependencia,
  veContratosDeSuUnidad,
  type PermisosUsuario,
} from "@/lib/permisos";

export type ResponsableRanura = "UNIDAD_GESTORA" | "TALENTO_HUMANO" | "BANCO_PROYECTOS";

export type Ranura = {
  clave: string;
  nombre: string;
  responsable: ResponsableRanura;
  /** "siempre"; "si-aplica" (no bloquea la radicación); "banco": solo si es un proyecto de inversión. */
  obligatoria: "siempre" | "si-aplica" | "banco";
  /** Quién lo firma en el SIC antes de radicar. */
  firma?: "JEFE" | "QUIEN_CARGA";
  /** Documento del oferente (A-BS-FO80): lo carga la Unidad Gestora. */
  delOferente?: boolean;
  ayuda?: string;
  /** Requisito del catálogo de GECON con el que queda asociado, si existe. Sin esto, el del mismo nombre de la casilla. */
  requisitoCatalogo?: { codigoFormato?: string; nombre?: string };
};

export const RANURAS_SOLICITUD: readonly Ranura[] = [
  {
    clave: "rt",
    nombre: "Requerimiento técnico (A-BS-FO85)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    firma: "JEFE",
    ayuda: "Lo firma en el SIC el jefe que aprueba los contratos de la dependencia.",
    requisitoCatalogo: { codigoFormato: "A-BS-FO85" },
  },
  {
    clave: "fo86",
    nombre: "Solicitud de personal idóneo para desarrollar el objeto contractual (A-BS-FO86)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    firma: "JEFE",
    ayuda: "La dependencia la dirige a Talento Humano y la firma en el SIC el mismo jefe que firma el RT (A-BS-PR29, act. 1).",
    requisitoCatalogo: { codigoFormato: "A-BS-FO86" },
  },
  {
    clave: "cert_personal",
    nombre: "Certificación de personal insuficiente",
    responsable: "TALENTO_HUMANO",
    obligatoria: "siempre",
    firma: "QUIEN_CARGA",
    ayuda:
      "Talento Humano certifica si en la planta hay o no personal idóneo y suficiente para el objeto. La carga y la firma Talento Humano (A-BS-PR29, act. 2; A-BS-FO80, n.º 6).",
  },
  {
    clave: "banco",
    nombre: "Certificación de registro del proyecto en el Banco de Programas y Proyectos",
    responsable: "BANCO_PROYECTOS",
    obligatoria: "banco",
    ayuda: "Solo si el contrato es de un proyecto de inversión del Plan de Acción (A-BS-PR29, act. 3).",
  },
  { clave: "carta", nombre: "Carta de presentación de la propuesta (sin inhabilidades ni incompatibilidades)", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  {
    clave: "sigep",
    nombre: "Formato único de hoja de vida SIGEP, firmado",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    requisitoCatalogo: { nombre: "Hoja de vida SIGEP" },
  },
  { clave: "bienes", nombre: "Declaración de bienes, rentas y conflictos de interés (Ley 2013 de 2019)", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "soportes", nombre: "Hoja de vida con soportes de estudios y experiencia", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  {
    clave: "informe",
    nombre: "Informe final o acta de liquidación del último contrato con la CDMB",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "Si ya tuvo contrato con la CDMB.",
  },
  { clave: "redam", nombre: "Consulta del Registro de Deudores Alimentarios Morosos (REDAM)", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "tarjeta", nombre: "Tarjeta profesional", responsable: "UNIDAD_GESTORA", obligatoria: "si-aplica", delOferente: true, ayuda: "Si la profesión la exige." },
  { clave: "identidad", nombre: "Documento de identidad", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "rut", nombre: "Registro Único Tributario (RUT) actualizado", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "salud", nombre: "Acreditación de afiliación a salud", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "pension", nombre: "Acreditación de afiliación a pensión", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "medico", nombre: "Certificado médico preocupacional vigente", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
];

export const RESPONSABLE: Record<ResponsableRanura, string> = {
  UNIDAD_GESTORA: "Unidad Gestora",
  TALENTO_HUMANO: "Talento Humano",
  BANCO_PROYECTOS: "Banco de Programas y Proyectos",
};

export const ETIQUETA_ESTADO_SOLICITUD: Record<EstadoSolicitudContrato, string> = {
  BORRADOR: "En preparación",
  RADICADA: "Radicada en Contratación",
  DEVUELTA: "Devuelta a la Unidad Gestora",
  ACEPTADA: "Aceptada",
};

export function ranuraPorClave(clave: string): Ranura | undefined {
  return RANURAS_SOLICITUD.find((r) => r.clave === clave);
}

/** Ranuras que aplican a la solicitud: la del Banco de Proyectos solo si es un proyecto de inversión. */
export function ranurasQueAplican(s: { aplicaBancoProyectos: boolean }): Ranura[] {
  return RANURAS_SOLICITUD.filter((r) => r.obligatoria !== "banco" || s.aplicaBancoProyectos);
}

/** Con qué requisito del catálogo se asocia la casilla: el indicado o, si no, el que tiene su mismo nombre (A-BS-FO80). */
export function requisitoCatalogoDe(r: Ranura): { codigoFormato?: string; nombre?: string } {
  return r.requisitoCatalogo ?? { nombre: r.nombre };
}

/** A qué ranura corresponde un documento: por el requisito del catálogo o por su categoría (el nombre de la ranura). */
export function ranuraDeDocumento(doc: { categoria: string | null; requisito: { codigoFormato: string | null; nombre: string } | null }): Ranura | undefined {
  if (doc.requisito) {
    const { codigoFormato, nombre } = doc.requisito;
    const porRequisito = RANURAS_SOLICITUD.find((r) => {
      const c = requisitoCatalogoDe(r);
      return Boolean((c.codigoFormato && codigoFormato?.includes(c.codigoFormato)) || (c.nombre && c.nombre === nombre));
    });
    if (porRequisito) return porRequisito;
  }
  return RANURAS_SOLICITUD.find((r) => r.nombre === doc.categoria);
}

export type DocumentoDeRanura = {
  ranura: string;
  estadoValidacion: EstadoValidacionDocumentoContrato;
  /** Firmas hechas. */
  firmas: number;
  /** Firmas pedidas que siguen pendientes. */
  firmasPendientes: number;
};

export type EstadoRanura = "FALTA" | "POR_FIRMAR" | "LISTO" | "OPCIONAL";

/** Un documento con firma exigida está listo cuando tiene al menos una firma y ninguna pendiente. */
function firmado(d: DocumentoDeRanura): boolean {
  return d.firmas > 0 && d.firmasPendientes === 0;
}

/**
 * Estado de una casilla. `documentos` va en orden de carga: en las casillas con firma (RT, FO86, certificación) cuenta la última
 * versión, porque un documento firmado no se puede quitar y la corrección se hace cargando una nueva.
 */
export function estadoRanura(ranura: Ranura, documentos: DocumentoDeRanura[]): EstadoRanura {
  const propios = documentos.filter((d) => d.ranura === ranura.clave && d.estadoValidacion !== "RECHAZADO");
  if (propios.length === 0) return ranura.obligatoria === "si-aplica" ? "OPCIONAL" : "FALTA";
  if (ranura.firma && !firmado(propios[propios.length - 1]!)) return "POR_FIRMAR";
  return "LISTO";
}

/** Qué falta para poder radicar a Contratación. Vacío: se puede radicar. */
export function faltantesParaRadicar(s: { aplicaBancoProyectos: boolean }, documentos: DocumentoDeRanura[]): string[] {
  const faltan: string[] = [];
  for (const r of ranurasQueAplican(s)) {
    const estado = estadoRanura(r, documentos);
    if (estado === "FALTA") faltan.push(`${r.nombre}: falta cargarlo (${RESPONSABLE[r.responsable]}).`);
    else if (estado === "POR_FIRMAR") faltan.push(`${r.nombre}: falta la firma ${r.firma === "JEFE" ? "del jefe" : `de ${RESPONSABLE[r.responsable]}`}.`);
  }
  return faltan;
}

// ───────────────────────── Quién ve y quién hace qué ─────────────────────────

export type SolicitudParaPermisos = { dependenciaId: string; estado: EstadoSolicitudContrato; aplicaBancoProyectos: boolean };

export function solicitudEditable(estado: EstadoSolicitudContrato): boolean {
  return estado === "BORRADOR" || estado === "DEVUELTA";
}

export function esUnidadGestoraDe(p: PermisosUsuario, dependenciaId: string): boolean {
  return veContratosDeSuUnidad(p) && dependenciasDeUnidad(p).has(dependenciaId);
}

export function esJefeDe(p: PermisosUsuario, dependenciaId: string): boolean {
  return veContratosDeSuDependencia(p) && dependenciasDeJefe(p).has(dependenciaId);
}

export function esTalentoHumano(p: PermisosUsuario): boolean {
  return tieneRolContratacion(p, "TALENTO_HUMANO");
}

export function esBancoProyectos(p: PermisosUsuario): boolean {
  return tieneRolContratacion(p, "BANCO_PROYECTOS");
}

export function esServidorDesignado(p: PermisosUsuario): boolean {
  return p.esAdmin || tieneRolContratacion(p, "SERVIDOR_DESIGNADO");
}

/** Participa en las solicitudes: Unidad Gestora, jefe de dependencia, Talento Humano, Banco de Proyectos, Servidor designado o administrador. */
export function participaEnSolicitudes(p: PermisosUsuario): boolean {
  return p.esAdmin || veContratosDeSuUnidad(p) || veContratosDeSuDependencia(p) || esTalentoHumano(p) || esBancoProyectos(p) || esServidorDesignado(p);
}

/** Crea solicitudes quien es Unidad Gestora y tiene dependencia en su ficha (la solicitud queda de esa dependencia). */
export function puedeCrearSolicitudContrato(p: PermisosUsuario): boolean {
  if (!p.dependenciaId) return false;
  return p.esAdmin || (veContratosDeSuUnidad(p) && geconPuedeCargarDocumentos(p));
}

/**
 * COMPLETA: la Unidad Gestora y el jefe de la dependencia, el Servidor designado cuando está radicada y el administrador.
 * PARCIAL: Talento Humano y Banco de Proyectos, mientras no la acepten; ven los datos, el RT (Talento Humano, también el FO86) y lo que les toca cargar,
 * no los documentos personales del oferente.
 */
export function vistaDeSolicitud(p: PermisosUsuario, s: SolicitudParaPermisos): "COMPLETA" | "PARCIAL" | null {
  if (p.esAdmin || esUnidadGestoraDe(p, s.dependenciaId) || esJefeDe(p, s.dependenciaId)) return "COMPLETA";
  // El Servidor designado la recibe radicada y la sigue consultando mientras está devuelta (solo lectura).
  if ((s.estado === "RADICADA" || s.estado === "DEVUELTA") && esServidorDesignado(p)) return "COMPLETA";
  if (s.estado === "ACEPTADA") return null;
  if (esTalentoHumano(p)) return "PARCIAL";
  if (esBancoProyectos(p) && s.aplicaBancoProyectos) return "PARCIAL";
  return null;
}

/** Ranuras que esta persona ve en vista parcial: el RT, las que le toca cargar y, Talento Humano, el FO86 que le dirigen. */
export function ranuraVisibleEnParcial(p: PermisosUsuario, ranura: Ranura): boolean {
  if (ranura.clave === "rt") return true;
  if (ranura.clave === "fo86" && esTalentoHumano(p)) return true;
  return (ranura.responsable === "TALENTO_HUMANO" && esTalentoHumano(p)) || (ranura.responsable === "BANCO_PROYECTOS" && esBancoProyectos(p));
}

export function puedeCargarEnRanura(p: PermisosUsuario, s: SolicitudParaPermisos, ranura: Ranura): boolean {
  if (!solicitudEditable(s.estado) || !geconPuedeCargarDocumentos(p)) return false;
  if (ranura.obligatoria === "banco" && !s.aplicaBancoProyectos) return false;
  if (p.esAdmin) return true;
  if (ranura.responsable === "UNIDAD_GESTORA") return esUnidadGestoraDe(p, s.dependenciaId);
  if (ranura.responsable === "TALENTO_HUMANO") return esTalentoHumano(p);
  return esBancoProyectos(p);
}

/** La Unidad Gestora corrige los datos y radica mientras la solicitud está en preparación o devuelta. */
export function puedeGestionarSolicitud(p: PermisosUsuario, s: SolicitudParaPermisos): boolean {
  return solicitudEditable(s.estado) && (p.esAdmin || esUnidadGestoraDe(p, s.dependenciaId));
}

/** El Servidor designado de la Oficina de Contratación acepta o devuelve lo radicado. */
export function puedeRecibirSolicitud(p: PermisosUsuario, s: SolicitudParaPermisos): boolean {
  return s.estado === "RADICADA" && esServidorDesignado(p);
}

/** Quita un documento quien lo cargó (o el administrador), mientras no tenga firmas y la solicitud siga editable. */
export function puedeQuitarDocumentoSolicitud(
  p: PermisosUsuario,
  usuarioId: string,
  s: SolicitudParaPermisos,
  doc: { subidoPorId: string; firmas: number }
): boolean {
  return solicitudEditable(s.estado) && doc.firmas === 0 && (p.esAdmin || doc.subidoPorId === usuarioId);
}

/** Número provisional mientras es solicitud; al aceptarla recibe el número del expediente. */
export function numeroProvisionalSolicitud(anio: number, azar: string): string {
  return `SOL-${anio}-${azar.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`;
}

/** Documento del oferente como se guarda en el contratista: sin puntos ni espacios (los NIT conservan el guion). */
export function documentoOferente(documento: string | null | undefined): string {
  return (documento ?? "").replace(/[.\s]/g, "");
}
