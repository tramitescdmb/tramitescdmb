import { createHash } from "node:crypto";
import JSZip from "jszip";
import { db } from "@/lib/db";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import { descargarDocumento } from "@/lib/storage";
import { archivoEnZip, nombreEnZip } from "@/lib/zip-nombres";
import { conformarTomos } from "@/lib/tomos";

/**
 * Paquete de exportación de un expediente documental: el expediente completo, con las comunicaciones y los
 * documentos a los que se refiere (referencias cruzadas «responde a»), en un ZIP con índice, huellas y un informe de
 * las reglas aplicadas. El contenido de los documentos no se modifica.
 */

export const PROFUNDIDAD_REFERENCIAS = 5;
export const MAXIMO_COMUNICACIONES_REFERIDAS = 200;
export const MAXIMO_ARCHIVOS = 600;
export const MAXIMO_BYTES = 500 * 1024 * 1024;

export type ReglaMigracion = { codigo: string; nombre: string; descripcion: string };

export const REGLAS_MIGRACION: ReglaMigracion[] = [
  { codigo: "R01", nombre: "Documentos vigentes", descripcion: "Se exportan los documentos vigentes del expediente. Los documentos retirados no se incluyen; se listan en el índice con su fecha y motivo de retiro." },
  { codigo: "R02", nombre: "Referencias cruzadas", descripcion: `Se incluyen las comunicaciones relacionadas por «responde a», en ambos sentidos, hasta ${PROFUNDIDAD_REFERENCIAS} niveles y ${MAXIMO_COMUNICACIONES_REFERIDAS} comunicaciones, aunque estén en otro expediente o sin expediente. Se identifican como referencia en el índice.` },
  { codigo: "R03", nombre: "Memorandos", descripcion: "Los memorandos internos no pertenecen al archivo del SGDEA y no se incluyen aunque se relacionen con el expediente." },
  { codigo: "R04", nombre: "Nombres de archivo", descripcion: "Los caracteres no admitidos en nombres de archivo se reemplazan por «_», se restituye la extensión y los nombres repetidos se numeran. El nombre original se conserva en el índice." },
  { codigo: "R05", nombre: "Verificación de integridad", descripcion: "La huella SHA-256 de cada archivo se recalcula al exportar y se compara con la registrada. El índice indica si coincide, si no estaba registrada, si difiere o si el archivo no se encontró." },
  { codigo: "R06", nombre: "Metadatos sin transformar", descripcion: "Número, asunto, dependencia, serie, subserie, nivel de acceso, palabras clave y metadatos adicionales se exportan con el valor registrado." },
  { codigo: "R07", nombre: "Fechas", descripcion: "Las fechas se expresan en ISO 8601, en UTC." },
  { codigo: "R08", nombre: "Copias de preservación", descripcion: "Si el documento tiene copia PDF/A, se incluye junto con el original, con su propia huella; el original no se sustituye." },
  { codigo: "R09", nombre: "Contenido sin modificar", descripcion: "Los archivos se entregan byte a byte como están almacenados, sin conversión ni recompresión." },
];

export type EstadoIntegridad = "COINCIDE" | "SIN_HUELLA" | "DIFIERE" | "NO_ENCONTRADO";

export function estadoIntegridad(registrada: string | null, calculada: string | null): EstadoIntegridad {
  if (calculada === null) return "NO_ENCONTRADO";
  if (!registrada) return "SIN_HUELLA";
  return registrada.toLowerCase() === calculada ? "COINCIDE" : "DIFIERE";
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Asigna nombres únicos dentro del ZIP (R04): repite el nombre con « (2)», « (3)»… */
export function asignadorDeNombres() {
  const usados = new Set<string>();
  return (carpeta: string, d: { nombre: string; storagePath: string; mimeType?: string | null }) => {
    for (let n = 1; ; n++) {
      const ruta = `${carpeta}/${archivoEnZip(d, n)}`;
      if (!usados.has(ruta.toLowerCase())) {
        usados.add(ruta.toLowerCase());
        return ruta;
      }
    }
  };
}

/**
 * Recorre las referencias «responde a» a partir de un conjunto de comunicaciones. `enlaces` son pares (comunicación,
 * a quién responde). Devuelve los identificadores alcanzados fuera del conjunto inicial, por nivel, respetando los topes.
 */
export function alcanzarReferencias(
  inicio: string[],
  enlaces: { id: string; respondeAId: string | null }[],
  profundidad = PROFUNDIDAD_REFERENCIAS,
  maximo = MAXIMO_COMUNICACIONES_REFERIDAS
): { id: string; nivel: number }[] {
  const dentro = new Set(inicio);
  const resultado: { id: string; nivel: number }[] = [];
  let frontera = new Set(inicio);
  for (let nivel = 1; nivel <= profundidad && frontera.size > 0; nivel++) {
    const siguiente = new Set<string>();
    for (const e of enlaces) {
      const candidatos: string[] = [];
      if (e.respondeAId && frontera.has(e.id)) candidatos.push(e.respondeAId);
      if (e.respondeAId && frontera.has(e.respondeAId)) candidatos.push(e.id);
      for (const c of candidatos) {
        if (dentro.has(c) || siguiente.has(c)) continue;
        if (resultado.length >= maximo) return resultado;
        siguiente.add(c);
        resultado.push({ id: c, nivel });
      }
    }
    for (const c of siguiente) dentro.add(c);
    frontera = siguiente;
  }
  return resultado;
}

export function csvCelda(valor: string | number | null | undefined): string {
  const v = valor === null || valor === undefined ? "" : String(valor);
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export type ResumenPaquete = {
  documentos: number;
  documentosRetirados: number;
  comunicaciones: number;
  referencias: number;
  archivos: number;
  bytes: number;
  integridad: Record<EstadoIntegridad, number>;
  copiasPreservacion: number;
  nombresAjustados: number;
};

export class ErrorPaquete extends Error {}

type ArchivoPlano = {
  carpeta: string;
  nombre: string;
  storagePath: string;
  mimeType: string;
  tamanoBytes: number;
  hashSha256: string | null;
};

/** Arma el ZIP del expediente. Lanza ErrorPaquete si supera los topes de tamaño. */
export async function armarPaquete(expedienteId: string, generadoPor: string): Promise<{ zip: Buffer; resumen: ResumenPaquete; numero: string }> {
  const e = await db.expedienteDocumental.findUnique({
    where: { id: expedienteId },
    include: {
      dependencia: { select: { codigo: true, nombre: true } },
      serie: { select: { codigo: true, nombre: true, maxFoliosPorTomo: true } },
      subserie: { select: { codigo: true, nombre: true } },
      documentos: { orderBy: { ordenIndice: "asc" }, include: { tipoDocumental: { select: { nombre: true } }, retiradoPor: { select: { nombre: true } } } },
      comunicaciones: { where: SIN_MEMORANDOS, orderBy: { fechaRadicacion: "asc" }, include: { documentos: { orderBy: { createdAt: "asc" } } } },
    },
  });
  if (!e) throw new ErrorPaquete("El expediente no existe.");
  if (e.origen === "GECON") throw new ErrorPaquete("Los expedientes de contratación se exportan desde su propio módulo.");

  const vigentes = e.documentos.filter((d) => !d.retiradoEn);
  const retirados = e.documentos.filter((d) => d.retiradoEn);
  const idsComunicaciones = e.comunicaciones.map((c) => c.id);

  // Referencias cruzadas: se leen los enlaces «responde a» de las comunicaciones del expediente y de las que las rodean.
  const enlaces = new Map<string, string | null>();
  for (const c of e.comunicaciones) enlaces.set(c.id, c.respondeAId);
  let alcanzadas: { id: string; nivel: number }[] = [];
  if (idsComunicaciones.length > 0) {
    let frontera = idsComunicaciones;
    for (let i = 0; i < PROFUNDIDAD_REFERENCIAS && frontera.length > 0; i++) {
      const filas = await db.comunicacion.findMany({
        where: { ...SIN_MEMORANDOS, OR: [{ id: { in: frontera } }, { respondeAId: { in: frontera } }] },
        select: { id: true, respondeAId: true },
        take: 2000,
      });
      const padres = filas.map((f) => f.respondeAId).filter((x): x is string => !!x && !enlaces.has(x));
      const padresFilas = padres.length ? await db.comunicacion.findMany({ where: { ...SIN_MEMORANDOS, id: { in: padres } }, select: { id: true, respondeAId: true } }) : [];
      const nuevos: string[] = [];
      for (const f of [...filas, ...padresFilas]) {
        if (!enlaces.has(f.id)) {
          enlaces.set(f.id, f.respondeAId);
          nuevos.push(f.id);
        }
      }
      frontera = nuevos;
    }
    alcanzadas = alcanzarReferencias(idsComunicaciones, [...enlaces].map(([id, respondeAId]) => ({ id, respondeAId })));
  }
  const referidas = alcanzadas.length
    ? await db.comunicacion.findMany({
        where: { ...SIN_MEMORANDOS, id: { in: alcanzadas.map((a) => a.id) } },
        include: { documentos: { orderBy: { createdAt: "asc" } }, expedienteDocumental: { select: { numero: true } } },
      })
    : [];
  const nivelDe = new Map(alcanzadas.map((a) => [a.id, a.nivel]));
  const radicadoDe = new Map<string, string>();
  for (const c of [...e.comunicaciones, ...referidas]) radicadoDe.set(c.id, c.radicado);

  // Archivos a incluir, con su carpeta dentro del ZIP.
  const nombrar = asignadorDeNombres();
  const planos: (ArchivoPlano & { clave: string })[] = [];
  const agregar = (clave: string, carpeta: string, d: { nombre: string; storagePath: string; mimeType: string; tamanoBytes: number; hashSha256: string | null }) => {
    planos.push({ clave, carpeta, nombre: d.nombre, storagePath: d.storagePath, mimeType: d.mimeType, tamanoBytes: d.tamanoBytes, hashSha256: d.hashSha256 });
  };
  for (const d of vigentes) agregar(`doc:${d.id}`, "documentos", d);
  for (const c of e.comunicaciones) for (const d of c.documentos) agregar(`com:${d.id}`, `comunicaciones/${nombreEnZip(c.radicado)}`, d);
  for (const c of referidas) for (const d of c.documentos) agregar(`ref:${d.id}`, `referencias/${nombreEnZip(c.radicado)}`, d);

  if (planos.length > MAXIMO_ARCHIVOS) throw new ErrorPaquete(`El expediente tiene ${planos.length} archivos; el paquete admite hasta ${MAXIMO_ARCHIVOS}.`);
  const totalBytes = planos.reduce((s, p) => s + p.tamanoBytes, 0);
  if (totalBytes > MAXIMO_BYTES) throw new ErrorPaquete(`El expediente pesa ${(totalBytes / 1048576).toFixed(0)} MB; el paquete admite hasta ${MAXIMO_BYTES / 1048576} MB.`);

  const copias = await db.copiaPreservacion.findMany({
    where: { estado: "CONVERTIDO", OR: [{ origen: "EXPEDIENTE", documentoId: { in: vigentes.map((d) => d.id) } }, { origen: "RADICADO", documentoId: { in: [...e.comunicaciones, ...referidas].flatMap((c) => c.documentos.map((d) => d.id)) } }] },
    select: { origen: true, documentoId: true, storagePath: true, hashSha256: true, formato: true, tamanoBytes: true },
  });
  const copiaDe = new Map(copias.map((c) => [`${c.origen === "EXPEDIENTE" ? "doc" : "x"}:${c.documentoId}`, c]));

  const zip = new JSZip();
  const integridad: Record<EstadoIntegridad, number> = { COINCIDE: 0, SIN_HUELLA: 0, DIFIERE: 0, NO_ENCONTRADO: 0 };
  const entradas = new Map<string, { archivo: string; integridad: EstadoIntegridad; sha256: string | null; preservacion: { archivo: string; formato: string | null; sha256: string | null } | null }>();
  let bytes = 0;
  let nombresAjustados = 0;
  let copiasIncluidas = 0;
  for (const p of planos) {
    const ruta = nombrar(p.carpeta, { nombre: p.nombre, storagePath: p.storagePath, mimeType: p.mimeType });
    if (ruta.split("/").pop() !== p.nombre) nombresAjustados++;
    let calculada: string | null = null;
    try {
      const contenido = await descargarDocumento(p.storagePath);
      calculada = sha256(contenido);
      zip.file(ruta, contenido);
      bytes += contenido.length;
    } catch {
      calculada = null;
    }
    const estado = estadoIntegridad(p.hashSha256, calculada);
    integridad[estado]++;
    let preservacion: { archivo: string; formato: string | null; sha256: string | null } | null = null;
    const idBase = p.clave.slice(p.clave.indexOf(":") + 1);
    const copia = copiaDe.get(p.clave.startsWith("doc:") ? `doc:${idBase}` : `x:${idBase}`);
    if (copia?.storagePath) {
      try {
        const contenido = await descargarDocumento(copia.storagePath);
        const rutaCopia = `preservacion/${ruta.replace(/\.[^./]+$/, "")}.pdf`;
        zip.file(rutaCopia, contenido);
        bytes += contenido.length;
        copiasIncluidas++;
        preservacion = { archivo: rutaCopia, formato: copia.formato, sha256: sha256(contenido) };
      } catch {
        /* la copia no está: el original se exporta igual */
      }
    }
    entradas.set(p.clave, { archivo: ruta, integridad: estado, sha256: calculada, preservacion });
  }

  const fichaCom = (c: (typeof e.comunicaciones)[number] | (typeof referidas)[number], tipo: "COMUNICACION" | "REFERENCIA") => ({
    tipo,
    radicado: c.radicado,
    clase: c.tipo,
    fechaRadicacion: iso(c.fechaRadicacion),
    asunto: c.asunto,
    estado: c.estado,
    respondeA: c.respondeAId ? (radicadoDe.get(c.respondeAId) ?? null) : null,
    nivelReferencia: tipo === "REFERENCIA" ? (nivelDe.get(c.id) ?? null) : null,
    expedienteDeOrigen: "expedienteDocumental" in c ? (c.expedienteDocumental?.numero ?? null) : null,
    documentos: c.documentos.map((d) => ({
      nombre: d.nombre,
      mimeType: d.mimeType,
      tamanoBytes: d.tamanoBytes,
      hashSha256: d.hashSha256,
      ...(entradas.get(`${tipo === "COMUNICACION" ? "com" : "ref"}:${d.id}`) ?? {}),
    })),
  });

  const { porDocumento: tomoDe, tomos } = conformarTomos(vigentes.slice().sort((a, b) => a.ordenIndice - b.ordenIndice), e.serie?.maxFoliosPorTomo);
  const indice = {
    paquete: { version: 1, generadoEn: new Date().toISOString(), generadoPor },
    expediente: {
      numero: e.numero,
      asunto: e.asunto,
      descripcion: e.descripcion,
      estado: e.estado,
      dependencia: `${e.dependencia.codigo} — ${e.dependencia.nombre}`,
      serie: e.serie ? `${e.serie.codigo} — ${e.serie.nombre}` : null,
      subserie: e.subserie ? `${e.subserie.codigo} — ${e.subserie.nombre}` : null,
      nivelAcceso: e.nivelAcceso,
      fundamentoNivelAcceso: e.fundamentoNivelAcceso,
      fechaApertura: iso(e.fechaApertura),
      fechaCierre: iso(e.fechaCierre),
      indiceHash: e.indiceHash,
      palabrasClave: e.palabrasClave,
      metadatos: e.metadatos,
      tomos: tomos.map((t) => ({ tomo: t.tomo, de: tomos.length, folioDesde: t.folioDesde, folioHasta: t.folioHasta, documentos: t.documentos })),
    },
    documentos: vigentes.map((d) => ({
      orden: d.ordenIndice,
      nombre: d.nombre,
      descripcion: d.descripcion,
      tipoDocumental: d.tipoDocumental?.nombre ?? null,
      fechaDocumento: iso(d.fechaDocumento),
      folios: d.numeroFolios,
      tomo: tomoDe.get(d.id)?.tomo ?? null,
      mimeType: d.mimeType,
      tamanoBytes: d.tamanoBytes,
      hashSha256: d.hashSha256,
      reemplazaA: d.reemplazaId ? (e.documentos.find((x) => x.id === d.reemplazaId)?.nombre ?? null) : null,
      ...(entradas.get(`doc:${d.id}`) ?? {}),
    })),
    documentosRetirados: retirados.map((d) => ({ nombre: d.nombre, hashSha256: d.hashSha256, retiradoEn: iso(d.retiradoEn), retiradoPor: d.retiradoPor?.nombre ?? null, motivo: d.motivoRetiro })),
    comunicaciones: e.comunicaciones.map((c) => fichaCom(c, "COMUNICACION")),
    referenciasCruzadas: referidas.map((c) => fichaCom(c, "REFERENCIA")),
  };
  zip.file("indice.json", JSON.stringify(indice, null, 2));

  const filas = [["Parte", "Referencia", "Nombre", "Archivo en el paquete", "Tipo", "Tamaño (bytes)", "SHA-256 registrada", "SHA-256 calculada", "Integridad", "Copia PDF/A"]];
  for (const d of indice.documentos) filas.push(["Documento", `${d.orden}`, d.nombre, d.archivo ?? "", d.mimeType, `${d.tamanoBytes}`, d.hashSha256 ?? "", d.sha256 ?? "", d.integridad ?? "", d.preservacion?.archivo ?? ""]);
  for (const c of [...indice.comunicaciones, ...indice.referenciasCruzadas]) {
    for (const d of c.documentos) {
      const x = d as typeof d & { archivo?: string; integridad?: string; sha256?: string | null; preservacion?: { archivo: string } | null };
      filas.push([c.tipo === "COMUNICACION" ? "Comunicación" : "Referencia cruzada", c.radicado, d.nombre, x.archivo ?? "", d.mimeType, `${d.tamanoBytes}`, d.hashSha256 ?? "", x.sha256 ?? "", x.integridad ?? "", x.preservacion?.archivo ?? ""]);
    }
  }
  zip.file("indice.csv", "﻿" + filas.map((f) => f.map(csvCelda).join(";")).join("\r\n"));

  const resumen: ResumenPaquete = {
    documentos: vigentes.length,
    documentosRetirados: retirados.length,
    comunicaciones: e.comunicaciones.length,
    referencias: referidas.length,
    archivos: planos.length,
    bytes,
    integridad,
    copiasPreservacion: copiasIncluidas,
    nombresAjustados,
  };
  zip.file("informe-reglas.txt", informeReglas(e.numero, resumen, indice.paquete.generadoEn, generadoPor));
  return { zip: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }), resumen, numero: e.numero };
}

/** Informe de las reglas aplicadas en la exportación, con lo que cada una produjo. */
export function informeReglas(numero: string, r: ResumenPaquete, generadoEn: string, generadoPor: string): string {
  const resultado: Record<string, string> = {
    R01: `${r.documentos} documento(s) incluido(s); ${r.documentosRetirados} retirado(s) listado(s) sin contenido.`,
    R02: `${r.referencias} comunicación(es) de referencia incluida(s); ${r.comunicaciones} comunicación(es) propia(s) del expediente.`,
    R03: "Memorandos excluidos.",
    R04: `${r.nombresAjustados} nombre(s) de archivo ajustado(s).`,
    R05: `${r.integridad.COINCIDE} coinciden; ${r.integridad.SIN_HUELLA} sin huella registrada; ${r.integridad.DIFIERE} difieren; ${r.integridad.NO_ENCONTRADO} no encontrados.`,
    R06: "Metadatos exportados con el valor registrado.",
    R07: "Fechas en ISO 8601, UTC.",
    R08: `${r.copiasPreservacion} copia(s) PDF/A incluida(s).`,
    R09: `${r.archivos} archivo(s), ${r.bytes} byte(s), sin modificar.`,
  };
  return [
    `INFORME DE REGLAS APLICADAS EN LA EXPORTACIÓN`,
    `Expediente: ${numero}`,
    `Generado: ${generadoEn}`,
    `Generado por: ${generadoPor}`,
    "",
    ...REGLAS_MIGRACION.flatMap((x) => [`${x.codigo} · ${x.nombre}`, `  Regla: ${x.descripcion}`, `  Resultado: ${resultado[x.codigo]}`, ""]),
  ].join("\r\n");
}

export { nombreEnZip };
