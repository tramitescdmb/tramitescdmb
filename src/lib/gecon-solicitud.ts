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
  puedeEliminarExpedienteContractual,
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
  /**
   * Quién firma: el jefe que aprueba (RT y FO86, con Proyectó y Revisó si aprueba otra dependencia), quien lo carga, o el
   * Coordinador del Grupo de Talento Humano (si lo carga otra persona de Talento Humano, ella firma antes como Proyectó).
   */
  firma?: "JEFE" | "QUIEN_CARGA" | "COORDINADOR_TH";
  /** Documento del oferente (A-BS-FO80): lo carga la Unidad Gestora. */
  delOferente?: boolean;
  ayuda?: string;
  /** Requisito del catálogo de GECON con el que queda asociado, si existe. Sin esto, el del mismo nombre de la casilla. */
  requisitoCatalogo?: { codigoFormato?: string; nombre?: string };
};

/** Nombre del requisito del catálogo (A-BS-FO80 n.º 15) al que sigue asociada la casilla de la hoja de vida. */
export const NOMBRE_REQUISITO_HOJA_DE_VIDA = "Hoja de vida con soportes de estudios y experiencia";

export const RANURAS_SOLICITUD: readonly Ranura[] = [
  {
    clave: "rt",
    nombre: "Requerimiento técnico (A-BS-FO85)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    firma: "JEFE",
    ayuda:
      "Lo firma en el SIC el jefe que aprueba los contratos de la dependencia. Si los aprueba otra (la SAF, para la Dirección General, ADEI, OCI y CDI: Manual A-BS-MA01, num. 2.7.2), firman en orden quien lo proyecta, el jefe de la oficina (Revisó) y el jefe que aprueba.",
    requisitoCatalogo: { codigoFormato: "A-BS-FO85" },
  },
  {
    clave: "fo86",
    nombre: "Solicitud de personal idóneo para desarrollar el objeto contractual (A-BS-FO86)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    firma: "JEFE",
    ayuda:
      "La dependencia la dirige a Talento Humano y la firma en el SIC el mismo jefe que firma el RT (A-BS-PR29, act. 1), con el mismo orden: Proyectó y Revisó cuando aprueba otra dependencia.",
    requisitoCatalogo: { codigoFormato: "A-BS-FO86" },
  },
  {
    clave: "cert_personal",
    nombre: "Certificación de personal insuficiente",
    responsable: "TALENTO_HUMANO",
    obligatoria: "siempre",
    firma: "COORDINADOR_TH",
    ayuda:
      "Talento Humano certifica si en la planta hay o no personal idóneo y suficiente para el objeto (A-BS-PR29, act. 2; A-BS-FO80, n.º 6). La firma el Coordinador del Grupo de Talento Humano; si la carga otra persona del grupo, ella firma antes como Proyectó.",
  },
  {
    clave: "banco",
    nombre: "Certificación de registro del proyecto en el Banco de Programas y Proyectos",
    responsable: "BANCO_PROYECTOS",
    obligatoria: "banco",
    ayuda: "Solo si el contrato es de un proyecto de inversión del Plan de Acción (A-BS-PR29, act. 3).",
  },
  // La carta de presentación de la propuesta (A-BS-FO80, n.º 12) ya no va en la solicitud: la carga y la firma el
  // oferente en GECON una vez publicada la invitación (especificación, paso 14). Ver gecon-propuesta.ts.
  {
    clave: "sigep",
    nombre: "Formato único de hoja de vida SIGEP, firmado",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    requisitoCatalogo: { nombre: "Hoja de vida SIGEP" },
  },
  { clave: "bienes", nombre: "Declaración de bienes, rentas y conflictos de interés (Ley 2013 de 2019)", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  // A-BS-FO80 n.º 15, dividido en cuatro casillas (decisión del usuario, 13-dic-2026): la hoja de vida y, aparte, la
  // educación formal, la no formal y la experiencia. La hoja de vida sigue asociada al requisito que ya existía.
  {
    clave: "soportes",
    nombre: "Hoja de vida personal, actualizada, firmada y con foto",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Sin los soportes: los diplomas, los cursos y las certificaciones van en las tres casillas siguientes.",
    requisitoCatalogo: { nombre: NOMBRE_REQUISITO_HOJA_DE_VIDA },
  },
  {
    clave: "educacion_formal",
    nombre: "Educación formal: diplomas o actas de grado",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda:
      "Todos los títulos, en uno o varios PDF, del más alto al más bajo (doctorado, maestría, especialización, profesional, tecnólogo, técnico, bachiller). Si los PDF son digitales, GECON lee los títulos de todos y propone la profesión del oferente.",
  },
  {
    clave: "educacion_no_formal",
    nombre: "Educación no formal: cursos, diplomados y seminarios",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "Si los tiene. En uno o varios PDF.",
  },
  // Opcional: no bloquea la radicación ni cuenta como faltante (decisión del usuario, 23-dic-2026).
  {
    clave: "idiomas",
    nombre: "Idiomas: certificados",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "Si los tiene. En uno o varios PDF.",
  },
  {
    clave: "experiencia",
    nombre: "Experiencia: certificaciones laborales y docentes",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "En uno o varios PDF, de la más reciente a la más antigua. Si el perfil del RT exige experiencia, la Oficina de Contratación la verifica para la idoneidad.",
  },
  {
    clave: "informe",
    nombre: "Informe final o acta de liquidación del último contrato con la CDMB",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "Si ya tuvo contrato con la CDMB.",
  },
  { clave: "redam", nombre: "Consulta del Registro de Deudores Alimentarios Morosos (REDAM)", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  // La lista «DOCUMENTOS CPS» de la CDMB se los pide al oferente (decisión del usuario, 13-dic-2026): van al requisito de
  // verificación de Contratación del catálogo (A-BS-FO80 n.º 17 a 20, 23 y 30), que Contratación revisa al recibir.
  {
    clave: "antecedentes_fiscales",
    nombre: "Antecedentes fiscales (Contraloría General de la República)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Actualizados.",
    requisitoCatalogo: { nombre: "Verificación de antecedentes fiscales (Contraloría General de la República)" },
  },
  {
    clave: "antecedentes_disciplinarios",
    nombre: "Antecedentes disciplinarios (Procuraduría General de la Nación)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Actualizados.",
    requisitoCatalogo: { nombre: "Verificación de antecedentes disciplinarios (Procuraduría General de la Nación)" },
  },
  {
    clave: "antecedentes_judiciales",
    nombre: "Antecedentes y requerimientos judiciales (Policía Nacional)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Actualizados.",
    requisitoCatalogo: { nombre: "Verificación de antecedentes y requerimientos judiciales (Policía Nacional)" },
  },
  {
    clave: "rnmc",
    nombre: "Registro Nacional de Medidas Correctivas (RNMC)",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    requisitoCatalogo: { nombre: "Verificación en el Registro Nacional de Medidas Correctivas (RNMC)" },
  },
  // Obligatoria: la entrega el oferente y la carga la Unidad Gestora (decisión del usuario, 18-dic-2026).
  {
    clave: "delitos_sexuales",
    nombre: "Consulta de inhabilidades por delitos sexuales cometidos contra menores de 18 años",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Ley 1918 de 2018: consulta en la página de la Policía Nacional con el número de cédula del oferente (A-BS-FO80, n.º 22).",
    requisitoCatalogo: { nombre: "Consulta de inhabilidades por delitos sexuales cometidos contra menores de 18 años" },
  },
  // Obligatoria desde el 18-dic-2026 (decisión del usuario).
  {
    clave: "antecedentes_profesion",
    nombre: "Antecedentes disciplinarios de la tarjeta o matrícula profesional",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Del consejo profesional que corresponda a la profesión del oferente: Rama Judicial, COPNIA u otro (A-BS-FO80, n.º 23).",
    requisitoCatalogo: { nombre: "Antecedentes disciplinarios de la profesión (Rama Judicial, COPNIA u otro consejo profesional)" },
  },
  { clave: "tarjeta", nombre: "Tarjeta profesional", responsable: "UNIDAD_GESTORA", obligatoria: "si-aplica", delOferente: true, ayuda: "Si la profesión la exige." },
  { clave: "identidad", nombre: "Documento de identidad", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "rut", nombre: "Registro Único Tributario (RUT) actualizado", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "salud", nombre: "Acreditación de afiliación a salud", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  { clave: "pension", nombre: "Acreditación de afiliación a pensión", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  {
    clave: "libreta_militar",
    nombre: "Libreta militar",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "si-aplica",
    delOferente: true,
    ayuda: "Hombres menores de 50 años.",
    requisitoCatalogo: { nombre: "Verificación de la situación militar (menores de 50 años)" },
  },
  { clave: "medico", nombre: "Certificado médico preocupacional vigente", responsable: "UNIDAD_GESTORA", obligatoria: "siempre", delOferente: true },
  // A-BS-FO80 n.º 42. Obligatoria desde el inicio (decisión del usuario, 9-dic-2026): Tesorería la consulta para girar.
  {
    clave: "bancaria",
    nombre: "Certificación de la cuenta bancaria del oferente",
    responsable: "UNIDAD_GESTORA",
    obligatoria: "siempre",
    delOferente: true,
    ayuda: "Expedida por el banco a nombre del oferente: es la cuenta donde la CDMB le paga. Tesorería la consulta en GECON para girar cada cuenta.",
    requisitoCatalogo: { codigoFormato: "CERT-BANCARIA" },
  },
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

/**
 * Requisitos del catálogo que reciben documentos del oferente sin firma en GECON (hoja de vida, diplomas, cursos,
 * certificaciones…): la Unidad Gestora puede cargar varios archivos y todos cuentan, no solo el último. Los que llevan
 * firma (RT, A-BS-FO86, certificación de Talento Humano) sí son versiones: cuenta la última (22-dic-2026).
 */
export function requisitoAdmiteVariosArchivos(requisito: { nombre: string; codigoFormato?: string | null }): boolean {
  return RANURAS_SOLICITUD.some(
    (r) =>
      r.delOferente &&
      !r.firma &&
      (r.requisitoCatalogo?.codigoFormato
        ? r.requisitoCatalogo.codigoFormato === requisito.codigoFormato
        : (r.requisitoCatalogo?.nombre ?? r.nombre) === requisito.nombre)
  );
}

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
  // También por el nombre de su requisito: los cargados antes de renombrar una casilla (la hoja de vida, 13-dic-2026).
  return RANURAS_SOLICITUD.find((r) => r.nombre === doc.categoria || requisitoCatalogoDe(r).nombre === doc.categoria);
}

export type DocumentoDeRanura = {
  ranura: string;
  estadoValidacion: EstadoValidacionDocumentoContrato;
  /** Firmas hechas. */
  firmas: number;
  /** Firmas pedidas que siguen pendientes. */
  firmasPendientes: number;
};

/** Una firma del RT o del FO86, en el orden en que se firma. */
export type PasoFirmaJefe = { usuarioId: string; calidad: "PROYECTO" | "REVISO" | "PRINCIPAL"; orden: number };

/**
 * Quién firma el RT y el FO86. Si los aprueba la misma oficina o subdirección, solo su jefe (como hasta ahora). Si los
 * aprueba otra dependencia (Manual A-BS-MA01, num. 2.7.2: la SAF aprueba, suscribe y remite el RT de la Dirección General,
 * ADEI, OCI y CDI, con base en las necesidades que comunica el titular de la dependencia), firman en orden: Proyectó, quien lo
 * carga; Revisó, el jefe de la oficina (si tiene uno en GECON); y el jefe que aprueba. Nadie firma dos veces: si quien carga es
 * el jefe de la oficina, firma solo como Revisó.
 */
export function secuenciaFirmasJefe(p: { cargaId: string; firmanteId: string; revisorId: string | null; otraDependenciaAprueba: boolean }): PasoFirmaJefe[] {
  if (!p.otraDependenciaAprueba) return [{ usuarioId: p.firmanteId, calidad: "PRINCIPAL", orden: 1 }];
  const pasos: PasoFirmaJefe[] = [];
  if (p.cargaId !== p.firmanteId && p.cargaId !== p.revisorId) pasos.push({ usuarioId: p.cargaId, calidad: "PROYECTO", orden: 1 });
  if (p.revisorId && p.revisorId !== p.firmanteId) pasos.push({ usuarioId: p.revisorId, calidad: "REVISO", orden: 2 });
  pasos.push({ usuarioId: p.firmanteId, calidad: "PRINCIPAL", orden: 3 });
  return pasos;
}

/**
 * Quién firma la certificación de Talento Humano (A-BS-PR29, act. 2): el Coordinador del Grupo. Si la carga otra persona
 * de Talento Humano (funcionario o contratista), esa persona firma antes como Proyectó y después firma el coordinador.
 */
export function secuenciaFirmasCoordinadorTh(p: { cargaId: string; coordinadorId: string | null; cargaEsCoordinador: boolean }): PasoFirmaJefe[] {
  if (p.cargaEsCoordinador || !p.coordinadorId || p.cargaId === p.coordinadorId) return [{ usuarioId: p.cargaId, calidad: "PRINCIPAL", orden: 1 }];
  return [
    { usuarioId: p.cargaId, calidad: "PROYECTO", orden: 1 },
    { usuarioId: p.coordinadorId, calidad: "PRINCIPAL", orden: 2 },
  ];
}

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
    else if (estado === "POR_FIRMAR") faltan.push(`${r.nombre}: ${r.firma === "JEFE" || r.firma === "COORDINADOR_TH" ? "faltan firmas (en la casilla se ve de quién)" : `falta la firma de ${RESPONSABLE[r.responsable]}`}.`);
  }
  return faltan;
}

// ───────────────────────── Quién ve y quién hace qué ─────────────────────────

export type SolicitudParaPermisos = {
  dependenciaId: string;
  estado: EstadoSolicitudContrato;
  aplicaBancoProyectos: boolean;
  /** Para saber si quien consulta es el oferente invitado a esta solicitud. */
  expedienteId?: string;
};

/** Evento con que el oferente autoriza la consulta de antecedentes y el tratamiento de datos (23-dic-2026). */
export const EVENTO_AUTORIZACION_OFERENTE = "OFERENTE_AUTORIZACION";

/** El oferente invitado por la Unidad Gestora a esta solicitud, con el acceso vigente (23-dic-2026). */
export function esOferenteDe(p: PermisosUsuario, s: SolicitudParaPermisos): boolean {
  return Boolean(s.expedienteId && p.oferenteDeSolicitudes?.has(s.expedienteId));
}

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

/**
 * Consulta todas las solicitudes en trámite, de cualquier dependencia y en cualquier estado, para poder eliminarlas: el
 * administrador y quien puede eliminar expedientes (Jefe o Administrador de contratación). Solo consulta: cargar,
 * radicar, aceptar o devolver siguen siendo de quien le toca (22-dic-2026).
 */
export function veTodasLasSolicitudes(p: PermisosUsuario): boolean {
  return p.esAdmin || puedeEliminarExpedienteContractual(p);
}

/** Participa en las solicitudes: Unidad Gestora, jefe de dependencia, Talento Humano, Banco de Proyectos, Servidor designado, Jefe de contratación o administrador. */
export function participaEnSolicitudes(p: PermisosUsuario): boolean {
  return (
    veTodasLasSolicitudes(p) || veContratosDeSuUnidad(p) || veContratosDeSuDependencia(p) || esTalentoHumano(p) || esBancoProyectos(p) || esServidorDesignado(p)
  );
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
export function vistaDeSolicitud(p: PermisosUsuario, s: SolicitudParaPermisos): "COMPLETA" | "PARCIAL" | "OFERENTE" | null {
  if (veTodasLasSolicitudes(p) || esUnidadGestoraDe(p, s.dependenciaId) || esJefeDe(p, s.dependenciaId)) return "COMPLETA";
  // El Servidor designado la recibe radicada y la sigue consultando mientras está devuelta (solo lectura).
  if ((s.estado === "RADICADA" || s.estado === "DEVUELTA") && esServidorDesignado(p)) return "COMPLETA";
  if (s.estado === "ACEPTADA") return null;
  if (esTalentoHumano(p)) return "PARCIAL";
  if (esBancoProyectos(p) && s.aplicaBancoProyectos) return "PARCIAL";
  // El oferente invitado ve solo sus propias casillas (ranuraVisibleParaOferente).
  if (esOferenteDe(p, s)) return "OFERENTE";
  return null;
}

/** Las casillas que ve el oferente invitado: las suyas (A-BS-FO80, «Lo aporta: Oferente»). */
export function ranuraVisibleParaOferente(ranura: Ranura): boolean {
  return ranura.delOferente === true;
}

/** Ranuras que esta persona ve en vista parcial: el RT, las que le toca cargar y, Talento Humano, el FO86 que le dirigen. */
export function ranuraVisibleEnParcial(p: PermisosUsuario, ranura: Ranura): boolean {
  if (ranura.clave === "rt") return true;
  if (ranura.clave === "fo86" && esTalentoHumano(p)) return true;
  return (ranura.responsable === "TALENTO_HUMANO" && esTalentoHumano(p)) || (ranura.responsable === "BANCO_PROYECTOS" && esBancoProyectos(p));
}

export function puedeCargarEnRanura(p: PermisosUsuario, s: SolicitudParaPermisos, ranura: Ranura): boolean {
  if (!solicitudEditable(s.estado)) return false;
  // El oferente invitado carga sus propios documentos (lo decide la invitación, no la matriz de su perfil); la Unidad
  // Gestora puede seguir cargándolos por él.
  if (ranura.delOferente && esOferenteDe(p, s)) return true;
  if (!geconPuedeCargarDocumentos(p)) return false;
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

// ───────────── Paso 8: verificación del Servidor designado (22-dic-2026) ─────────────

/**
 * Lo que el Servidor designado verifica antes de aceptar y repartir (A-BS-PR29, act. 5): 1 el RT, 2 la solicitud de
 * personal idóneo (A-BS-FO86), 3 la certificación de Talento Humano y 4.1 la hoja de vida del SIGEP II. El resto lo
 * revisa el Profesional líder ya en el expediente.
 */
export const RANURAS_REVISION_SERVIDOR = ["rt", "fo86", "cert_personal", "sigep"] as const;

export type DocParaRevision = {
  id: string;
  ranura: string | null;
  estadoValidacion: "PENDIENTE" | "APROBADO" | "RECHAZADO";
  comentarioValidacion?: string | null;
};

export type EstadoRevisionServidor = {
  clave: string;
  nombre: string;
  /** La última versión cargada en la casilla, o null si no hay. */
  documentoId: string | null;
  estado: "SIN_DOCUMENTO" | "PENDIENTE" | "CUMPLE" | "NO_CUMPLE";
  observacion: string | null;
};

export function esRanuraDeRevisionServidor(clave: string | null | undefined): boolean {
  return Boolean(clave) && (RANURAS_REVISION_SERVIDOR as readonly string[]).includes(clave!);
}

/** Cómo va la verificación del paso 8, sobre la última versión de cada casilla (los documentos vienen en orden de carga). */
export function revisionDelServidor(docs: readonly DocParaRevision[]): EstadoRevisionServidor[] {
  return RANURAS_REVISION_SERVIDOR.map((clave) => {
    const ultimo = docs.filter((d) => d.ranura === clave).at(-1) ?? null;
    const estado: EstadoRevisionServidor["estado"] = !ultimo
      ? "SIN_DOCUMENTO"
      : ultimo.estadoValidacion === "APROBADO"
        ? "CUMPLE"
        : ultimo.estadoValidacion === "RECHAZADO"
          ? "NO_CUMPLE"
          : "PENDIENTE";
    return { clave, nombre: ranuraPorClave(clave)!.nombre, documentoId: ultimo?.id ?? null, estado, observacion: ultimo?.comentarioValidacion?.trim() || null };
  });
}

/** Lo que falta marcar «Cumple» antes de aceptar. */
export function faltanParaAceptar(revision: readonly EstadoRevisionServidor[]): string[] {
  return revision.filter((r) => r.estado !== "CUMPLE").map((r) => r.nombre);
}

/** «Requerimiento técnico: falta la firma del jefe. Hoja de vida…: está desactualizada.» */
export function observacionesNoCumple(revision: readonly EstadoRevisionServidor[]): string {
  return revision
    .filter((r) => r.estado === "NO_CUMPLE")
    .map((r) => `${r.nombre}: ${r.observacion ?? "no cumple"}`.replace(/\.?$/, "."))
    .join(" ");
}

/** El motivo de la devolución: las observaciones de lo que no cumple y el comentario general, si lo hay. */
export function motivoDeDevolucion(revision: readonly EstadoRevisionServidor[], comentario: string): string | null {
  const observaciones = observacionesNoCumple(revision);
  const general = comentario.trim();
  if (!observaciones && general.length < 5) return null;
  return [observaciones ? `No cumple: ${observaciones}` : "", general].filter(Boolean).join(" ").slice(0, 2000);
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

// ───────────────────────── Plazo y datos del oferente ─────────────────────────

/** Plazo estimado del RT, leído del texto de la solicitud: una duración (meses y días) o una fecha límite. */
export type PlazoLeido = { meses: number; dias: number } | { hasta: { anio: number | null; mes: number; dia: number } };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function sinTildes(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Lee el plazo como lo escriben en el RT: «6 meses», «seis (6) meses», «180 días», «5 meses y 15 días», «1 año»,
 * «hasta el 31 de diciembre de 2026» o «hasta el 31/12/2026». Null si no se entiende.
 */
export function leerPlazo(texto: string | null | undefined): PlazoLeido | null {
  const t = sinTildes(texto ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const numerica = t.match(/hasta(?: el)? (\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (numerica) {
    const [dia, mes, anio] = [Number(numerica[1]), Number(numerica[2]), Number(numerica[3])];
    return mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 ? { hasta: { anio, mes, dia } } : null;
  }
  const larga = t.match(new RegExp(`hasta(?: el)? (\\d{1,2}) de (${MESES.join("|")})(?: (?:de|del) (\\d{4}))?`));
  if (larga) return { hasta: { anio: larga[3] ? Number(larga[3]) : null, mes: MESES.indexOf(larga[2]) + 1, dia: Number(larga[1]) } };
  let meses = 0;
  let dias = 0;
  let hay = false;
  for (const m of t.matchAll(/(\d{1,4})\)?\s*(anos?|mes(?:es)?|semanas?|dias?)\b/g)) {
    const n = Number(m[1]);
    hay = true;
    if (m[2].startsWith("ano")) meses += 12 * n;
    else if (m[2].startsWith("mes")) meses += n;
    else if (m[2].startsWith("semana")) dias += 7 * n;
    else dias += n;
  }
  return hay && meses + dias > 0 ? { meses, dias } : null;
}

/** Fecha (sin hora, medianoche UTC) de un día calendario. */
export function soloFecha(anio: number, mes: number, dia: number): Date {
  return new Date(Date.UTC(anio, mes - 1, dia));
}

/** Fin estimado del contrato: el inicio (fecha sin hora) más el plazo leído, o la fecha límite del plazo. */
export function finEstimado(inicio: Date, plazo: PlazoLeido): Date {
  if ("hasta" in plazo) {
    const { mes, dia } = plazo.hasta;
    let anio = plazo.hasta.anio ?? inicio.getUTCFullYear();
    if (plazo.hasta.anio === null && soloFecha(anio, mes, dia) < inicio) anio += 1;
    return soloFecha(anio, mes, dia);
  }
  const y = inicio.getUTCFullYear();
  const m = inicio.getUTCMonth() + plazo.meses;
  const ultimoDia = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const conMeses = new Date(Date.UTC(y, m, Math.min(inicio.getUTCDate(), ultimoDia)));
  return new Date(conMeses.getTime() + plazo.dias * 86_400_000);
}

const CORREO_VALIDO = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;

export function correoOferenteValido(correo: string | null | undefined): boolean {
  return Boolean(correo && CORREO_VALIDO.test(correo.trim()));
}

/** Datos de la solicitud que hacen falta para radicar: el oferente (para su cuenta de dominio) y el plazo del RT. */
export function faltantesDeDatos(s: {
  oferenteNombre: string | null;
  oferenteDocumento: string | null;
  oferenteCorreo: string | null;
  oferenteProfesion: string | null;
  plazo: string | null;
}): string[] {
  const faltan: string[] = [];
  if (!s.oferenteNombre?.trim()) faltan.push("Falta el nombre completo del oferente.");
  if (!s.oferenteDocumento?.trim()) faltan.push("Falta el documento del oferente.");
  if (!correoOferenteValido(s.oferenteCorreo)) faltan.push("Falta el correo personal del oferente.");
  if (!s.oferenteProfesion?.trim()) faltan.push("Falta confirmar la profesión del oferente (según su título).");
  if (!s.plazo?.trim()) faltan.push("Falta el plazo estimado del RT.");
  else if (!leerPlazo(s.plazo)) faltan.push(`No se entiende el plazo «${s.plazo.trim()}»: escríbalo como «6 meses», «180 días» o «hasta el 31 de diciembre de 2026».`);
  return faltan;
}

/**
 * Plazo del RT (A-BS-FO85, «Condiciones del contrato» → «Plazo»), leído del texto del PDF cargado. Null si la casilla
 * está vacía o no se encuentra (p. ej. un RT escaneado).
 */
export function plazoDelRt(texto: string | null | undefined): string | null {
  const t = (texto ?? "").replace(/\s+/g, " ");
  const m = t.match(/CONDICIONES DEL CONTRATO\s*Plazo\s*:?\s*(.*?)\s*\bValor\b/i);
  const plazo = m?.[1]?.replace(/_{2,}/g, "").trim() ?? "";
  return plazo.length >= 2 && plazo.length <= 200 ? plazo : null;
}

// ───────────────────────── Profesión leída del diploma ─────────────────────────
// Decisión del usuario (13-dic-2026): GECON lee el título del PDF de educación formal y propone la profesión; la Unidad
// Gestora la confirma o la corrige. Solo con PDF digital: sin OCR (decisión del usuario), un diploma escaneado no trae
// texto y la profesión se escribe a mano.

/** Palabras con las que termina el título en el texto de un diploma o de un acta de grado. */
const FIN_DEL_TITULO =
  /\s+(?:en\s+testimonio|en\s+constancia|en\s+fe\s+de|dad[oa]s?\b|expedid|otorgad|confiri|confiere|seg[uú]n\b|resoluci|acta\b|registro\b|libro\b|folio\b|por\s+haber|a\s+(?!distancia\b)|quien\b|previo\b|cumplid|habiendo|a\s+los\b|el\s+d[ií]a\b|de\s+fecha|con\s+(?:el\s+|la\s+)?(?:n[uú]mero|registro|resoluci|acta)|ciudad\b|bogot|bucaramanga|medell|colombia\b|rector|secretari|decan|firma|$)/i;

const PALABRAS_MINUSCULA = new Set(["de", "del", "en", "y", "e", "la", "las", "los", "el", "con", "para", "a"]);

/** «INGENIERO DE SISTEMAS» → «Ingeniero de Sistemas». */
export function formatoProfesion(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i > 0 && PALABRAS_MINUSCULA.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

/** Títulos que aparecen en el texto de los diplomas o actas de grado, en el orden del PDF y sin repetir. */
export function titulosDelDiploma(texto: string | null | undefined): string[] {
  const t = (texto ?? "").replace(/\s+/g, " ");
  const titulos: string[] = [];
  for (const m of t.matchAll(/t[ií]tulo\s+(?:profesional\s+|acad[eé]mico\s+|universitario\s+)?(?:de|en|como)\s*:?\s+/gi)) {
    const resto = t.slice(m.index! + m[0].length, m.index! + m[0].length + 160);
    const corte = resto.search(FIN_DEL_TITULO);
    const titulo = (corte >= 0 ? resto.slice(0, corte) : resto).replace(/[«»"“”.,;:]+/g, " ").trim();
    const palabras = titulo.split(/\s+/).filter(Boolean);
    if (palabras.length === 0 || palabras.length > 10 || !/^[\p{L} ]+$/u.test(titulo)) continue;
    const limpio = formatoProfesion(titulo);
    if (!titulos.some((x) => x.toLowerCase() === limpio.toLowerCase())) titulos.push(limpio);
  }
  return titulos;
}

const POSGRADO_O_BACHILLER = /^(especialista|mag[ií]ster|magister|maestr[ií]a|doctor|doctorado|bachiller)\b/i;

/** La profesión que se propone: el primer título de pregrado (no posgrado ni bachiller); si no hay, el primero. */
export function profesionSugerida(titulos: readonly string[]): string | null {
  return titulos.find((t) => !POSGRADO_O_BACHILLER.test(t)) ?? titulos[0] ?? null;
}
