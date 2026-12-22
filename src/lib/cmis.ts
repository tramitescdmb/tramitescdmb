import { db } from "@/lib/db";

/**
 * Enlace «Browser» (JSON sobre HTTP) del estándar CMIS 1.1 de OASIS, en modo de lectura. Cada expediente de acceso
 * público es una carpeta de la raíz y sus documentos vigentes son los documentos de esa carpeta. Los metadatos son
 * públicos; el contenido de los documentos solo se entrega a quien tiene sesión con permiso sobre el archivo.
 */

export const REPOSITORIO_CMIS = "sgdea";
export const MAXIMO_CMIS = 100;

export type PropiedadesCmis = Record<string, string | number | boolean | null>;
export type ObjetoCmis = { succinctProperties: PropiedadesCmis };

export function idExpediente(id: string) {
  return `exp:${id}`;
}
export function idDocumento(id: string) {
  return `doc:${id}`;
}

export function leerIdCmis(objectId: string): { tipo: "raiz" } | { tipo: "exp" | "doc"; id: string } | null {
  if (objectId === "root") return { tipo: "raiz" };
  const m = /^(exp|doc):([A-Za-z0-9_-]{5,40})$/.exec(objectId);
  return m ? { tipo: m[1] as "exp" | "doc", id: m[2] } : null;
}

const instante = (d: Date) => d.getTime();

export function propiedadesRaiz(): PropiedadesCmis {
  return {
    "cmis:objectId": "root",
    "cmis:baseTypeId": "cmis:folder",
    "cmis:objectTypeId": "cmis:folder",
    "cmis:name": "Archivo electrónico",
    "cmis:path": "/",
    "cmis:createdBy": "sgdea",
    "cmis:lastModifiedBy": "sgdea",
  };
}

export function propiedadesExpediente(e: { id: string; numero: string; asunto: string; fechaApertura: Date; updatedAt: Date; estado: string }): PropiedadesCmis {
  return {
    "cmis:objectId": idExpediente(e.id),
    "cmis:baseTypeId": "cmis:folder",
    "cmis:objectTypeId": "cmis:folder",
    "cmis:name": e.numero,
    "cmis:description": e.asunto,
    "cmis:parentId": "root",
    "cmis:path": `/${e.numero}`,
    "cmis:creationDate": instante(e.fechaApertura),
    "cmis:lastModificationDate": instante(e.updatedAt),
    "cmis:createdBy": "sgdea",
    "cmis:lastModifiedBy": "sgdea",
  };
}

export function propiedadesDocumento(d: { id: string; expedienteDocumentalId: string; nombre: string; descripcion: string | null; mimeType: string; tamanoBytes: number; hashSha256: string | null; createdAt: Date }): PropiedadesCmis {
  return {
    "cmis:objectId": idDocumento(d.id),
    "cmis:baseTypeId": "cmis:document",
    "cmis:objectTypeId": "cmis:document",
    "cmis:name": d.nombre,
    "cmis:description": d.descripcion,
    "cmis:creationDate": instante(d.createdAt),
    "cmis:lastModificationDate": instante(d.createdAt),
    "cmis:createdBy": "sgdea",
    "cmis:lastModifiedBy": "sgdea",
    "cmis:isImmutable": true,
    "cmis:isLatestVersion": true,
    "cmis:isMajorVersion": true,
    "cmis:isLatestMajorVersion": true,
    "cmis:contentStreamLength": d.tamanoBytes,
    "cmis:contentStreamMimeType": d.mimeType,
    "cmis:contentStreamFileName": d.nombre,
    "cmis:contentStreamId": idDocumento(d.id),
    ...(d.hashSha256 ? { "cmis:contentStreamHash": `{sha-256}${d.hashSha256}` } : {}),
    "sgdea:parentId": idExpediente(d.expedienteDocumentalId),
  };
}

export function informacionRepositorio(urlBase: string, nombre: string) {
  return {
    repositoryId: REPOSITORIO_CMIS,
    repositoryName: nombre,
    repositoryDescription: "Expedientes de acceso público del archivo electrónico (solo lectura)",
    vendorName: "SGDEA",
    productName: "SGDEA",
    productVersion: "1",
    rootFolderId: "root",
    cmisVersionSupported: "1.1",
    repositoryUrl: `${urlBase}/${REPOSITORIO_CMIS}`,
    rootFolderUrl: `${urlBase}/${REPOSITORIO_CMIS}/root`,
    changesIncomplete: true,
    capabilities: {
      capabilityContentStreamUpdatability: "none",
      capabilityChanges: "none",
      capabilityRenditions: "none",
      capabilityGetDescendants: false,
      capabilityGetFolderTree: false,
      capabilityMultifiling: false,
      capabilityUnfiling: false,
      capabilityVersionSpecificFiling: false,
      capabilityPWCUpdatable: false,
      capabilityPWCSearchable: false,
      capabilityAllVersionsSearchable: false,
      capabilityQuery: "none",
      capabilityJoin: "none",
      capabilityACL: "none",
    },
  };
}

export async function hijosDeRaiz(salto: number, maximo: number) {
  const where = { nivelAcceso: "PUBLICA" as const };
  const [total, filas] = await Promise.all([
    db.expedienteDocumental.count({ where }),
    db.expedienteDocumental.findMany({ where, orderBy: { numero: "asc" }, skip: salto, take: maximo, select: { id: true, numero: true, asunto: true, fechaApertura: true, updatedAt: true, estado: true } }),
  ]);
  return { total, objetos: filas.map((e) => ({ object: { succinctProperties: propiedadesExpediente(e) } })) };
}

export async function expedientePublico(id: string) {
  return db.expedienteDocumental.findFirst({ where: { id, nivelAcceso: "PUBLICA" }, select: { id: true, numero: true, asunto: true, fechaApertura: true, updatedAt: true, estado: true } });
}

export async function hijosDeExpediente(expedienteId: string, salto: number, maximo: number) {
  const where = { expedienteDocumentalId: expedienteId, retiradoEn: null };
  const [total, filas] = await Promise.all([
    db.documentoArchivo.count({ where }),
    db.documentoArchivo.findMany({ where, orderBy: { ordenIndice: "asc" }, skip: salto, take: maximo, select: { id: true, expedienteDocumentalId: true, nombre: true, descripcion: true, mimeType: true, tamanoBytes: true, hashSha256: true, createdAt: true } }),
  ]);
  return { total, objetos: filas.map((d) => ({ object: { succinctProperties: propiedadesDocumento(d) } })) };
}

export async function documentoPublico(id: string) {
  return db.documentoArchivo.findFirst({
    where: { id, retiradoEn: null, expediente: { nivelAcceso: "PUBLICA" } },
    select: { id: true, expedienteDocumentalId: true, nombre: true, descripcion: true, mimeType: true, tamanoBytes: true, hashSha256: true, createdAt: true, storagePath: true },
  });
}

export async function resumenCmis() {
  const [expedientes, documentos] = await Promise.all([
    db.expedienteDocumental.count({ where: { nivelAcceso: "PUBLICA" } }),
    db.documentoArchivo.count({ where: { retiradoEn: null, expediente: { nivelAcceso: "PUBLICA" } } }),
  ]);
  return { expedientes, documentos };
}
