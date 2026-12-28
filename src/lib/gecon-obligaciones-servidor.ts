// GECON · Obligaciones del contratista y evidencias del mes (CD-CPS), en el servidor. Ver gecon-obligaciones.ts.

import JSZip from "jszip";
import { db } from "@/lib/db";
import { registrarEventoContratacion } from "@/lib/contratacion";
import { contratistaPuedeEditar, aplicaInformeDelMes } from "@/lib/gecon-informe-mes";
import { ErrorInforme } from "@/lib/gecon-informe-mes-servidor";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { puedeAprobarEtapaContratacion, type PermisosUsuario } from "@/lib/permisos";
import {
  buildStoragePath,
  crearUrlSubidaFirmada,
  deleteDocumento,
  descargarDocumento,
  inspeccionarDocumento,
  MENSAJE_RUTA_AJENA,
  problemaArchivoSubido,
  rutaDeExpediente,
} from "@/lib/storage";
import { tipoPorExtension } from "@/lib/almacen";
import { extensionPermitidaEn, mensajeTipoNoPermitidoEn } from "@/lib/uploads-config";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import {
  carpetaObligacion,
  indiceEvidencias,
  LARGO_MINIMO_NOTA,
  nombreSinRepetir,
  normalizarObligaciones,
  TOPE_EVIDENCIA_BYTES,
  TOPE_EVIDENCIA_MB,
} from "@/lib/gecon-obligaciones";

const SELECT = {
  id: true,
  numero: true,
  codigoProceso: true,
  modalidadSeleccion: true,
  causalContratacionDirecta: true,
  etapaActual: true,
  cerrado: true,
  eliminado: true,
  fechaInicio: true,
  fechaFinEstimada: true,
  contratista: { select: { nombreORazonSocial: true, usuarioId: true } },
  supervisores: { select: { usuarioId: true } },
} as const;

async function contrato(expedienteId: string) {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT });
  if (!e || e.eliminado) throw new ErrorInforme("El expediente no existe.", 404);
  if (!aplicaInformeDelMes(e)) throw new ErrorInforme("Las obligaciones y evidencias del mes son, por ahora, solo de los contratos de prestación de servicios (CD-CPS).", 409);
  return e;
}

type Contrato = Awaited<ReturnType<typeof contrato>>;

const esContratista = (e: Contrato, usuarioId: string) => Boolean(e.contratista?.usuarioId) && e.contratista!.usuarioId === usuarioId;

function periodoDe(e: Contrato, clave: string) {
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const i = periodos.findIndex((p) => p.clave === clave);
  if (i < 0) throw new ErrorInforme("Ese mes no está dentro de las fechas del contrato.", 404);
  return { periodo: periodos[i]!, numero: i + 1 };
}

// ───────────────────────── Obligaciones ─────────────────────────

export async function obligacionesDelContrato(expedienteId: string) {
  return db.obligacionContrato.findMany({ where: { expedienteId }, orderBy: { orden: "asc" }, select: { id: true, orden: true, texto: true } });
}

/**
 * Quién edita las obligaciones: el supervisor del contrato mientras no se haya enviado ningún informe del mes; después,
 * solo el Jefe de Contratación (o el administrador), con una modificación del contrato.
 */
export async function edicionObligaciones(
  permisos: PermisosUsuario,
  e: { id: string; cerrado: boolean; supervisores: { usuarioId: string }[] },
  usuarioId: string
): Promise<{ puede: boolean; motivo: string | null }> {
  if (e.cerrado) return { puede: false, motivo: "El expediente está cerrado." };
  const jefe = puedeAprobarEtapaContratacion(permisos);
  const supervisor = e.supervisores.some((s) => s.usuarioId === usuarioId);
  if (!jefe && !supervisor) return { puede: false, motivo: null };
  if (jefe) return { puede: true, motivo: null };
  const enviados = await db.informeMensualContrato.count({ where: { expedienteId: e.id, enviadoEn: { not: null } } });
  return enviados > 0
    ? { puede: false, motivo: "Ya hay informes enviados: para cambiar las obligaciones, el Jefe de Contratación las ajusta con la modificación del contrato." }
    : { puede: true, motivo: null };
}

/** Guarda la lista de obligaciones (reemplaza la anterior). No deja quitar una obligación que ya tiene evidencias. */
export async function guardarObligaciones(expedienteId: string, textos: unknown, permisos: PermisosUsuario, usuarioId: string) {
  const e = await contrato(expedienteId);
  const { puede, motivo } = await edicionObligaciones(permisos, e, usuarioId);
  if (!puede) throw new ErrorInforme(motivo ?? "Solo el supervisor del contrato o el Jefe de Contratación registran las obligaciones.", 403);
  const r = normalizarObligaciones(textos);
  if ("error" in r) throw new ErrorInforme(r.error);
  const actuales = await db.obligacionContrato.findMany({
    where: { expedienteId },
    select: { id: true, orden: true, texto: true, _count: { select: { evidencias: true } } },
  });
  const sobran = actuales.filter((o) => o.orden > r.obligaciones.length);
  const conEvidencias = sobran.find((o) => o._count.evidencias > 0);
  if (conEvidencias) throw new ErrorInforme(`La obligación n.º ${conEvidencias.orden} ya tiene evidencias cargadas: no se puede quitar.`, 409);
  await db.$transaction([
    db.obligacionContrato.deleteMany({ where: { id: { in: sobran.map((o) => o.id) } } }),
    ...r.obligaciones.map((texto, i) =>
      db.obligacionContrato.upsert({
        where: { expedienteId_orden: { expedienteId, orden: i + 1 } },
        create: { expedienteId, orden: i + 1, texto, creadoPorId: usuarioId },
        update: { texto },
      })
    ),
  ]);
  const cambio = actuales.length === 0 ? "Registró" : "Actualizó";
  await registrarEventoContratacion(expedienteId, "OBLIGACIONES_CONTRATO", `${cambio} las ${r.obligaciones.length} obligaciones específicas del contratista.`, usuarioId);
}

// ───────────────────────── Evidencias del mes ─────────────────────────

export async function evidenciasDelMes(expedienteId: string, clave: string) {
  return db.evidenciaInformeMes.findMany({
    where: { expedienteId, periodo: clave },
    orderBy: { createdAt: "asc" },
    select: { id: true, obligacionId: true, storagePath: true, nombre: true, mimeType: true, tamano: true, sinActividad: true, nota: true, createdAt: true },
  });
}

/** El contratista puede cambiar las evidencias: expediente en Contractual, mes del contrato e informe sin enviar. */
async function exigirContratistaEditando(expedienteId: string, clave: string, usuarioId: string) {
  const e = await contrato(expedienteId);
  if (e.cerrado) throw new ErrorInforme("El expediente está cerrado.", 409);
  if (e.etapaActual !== "CONTRACTUAL") throw new ErrorInforme("El informe del mes se tramita en la etapa Contractual.", 409);
  if (!esContratista(e, usuarioId)) throw new ErrorInforme("Solo el contratista carga las evidencias de su informe.", 403);
  const { periodo, numero } = periodoDe(e, clave);
  const informe = await db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId, periodo: clave } }, select: { estado: true } });
  if (informe && !contratistaPuedeEditar(informe.estado)) throw new ErrorInforme("El informe de este mes ya se envió: las evidencias ya no se cambian.", 409);
  return { e, periodo, numero };
}

async function obligacionDe(expedienteId: string, obligacionId: unknown) {
  if (typeof obligacionId !== "string") throw new ErrorInforme("Falta la obligación.");
  const o = await db.obligacionContrato.findFirst({ where: { id: obligacionId, expedienteId }, select: { id: true, orden: true } });
  if (!o) throw new ErrorInforme("Esa obligación no es de este contrato.", 404);
  return o;
}

/** Ruta y permiso para que el navegador suba una evidencia (hasta 10 MB). */
export async function firmarSubidaEvidencia(expedienteId: string, clave: string, fileName: string, usuarioId: string) {
  await exigirContratistaEditando(expedienteId, clave, usuarioId);
  if (!fileName) throw new ErrorInforme("Falta el nombre del archivo.");
  const { extensionesPermitidas } = await getConfiguracionSitio();
  if (!extensionPermitidaEn(fileName, extensionesPermitidas)) throw new ErrorInforme(mensajeTipoNoPermitidoEn(fileName, extensionesPermitidas));
  const path = buildStoragePath(expedienteId, fileName);
  const { token } = await crearUrlSubidaFirmada(path, TOPE_EVIDENCIA_MB);
  return { path, token };
}

/** Registra una evidencia ya subida. Si la obligación estaba «sin actividad», deja de estarlo. */
export async function registrarEvidencia(expedienteId: string, clave: string, datos: { obligacionId: unknown; path: unknown; nombre: unknown }, usuarioId: string) {
  const { numero, periodo } = await exigirContratistaEditando(expedienteId, clave, usuarioId);
  const o = await obligacionDe(expedienteId, datos.obligacionId);
  if (!rutaDeExpediente(datos.path, expedienteId)) throw new ErrorInforme(MENSAJE_RUTA_AJENA);
  const ruta = datos.path;
  const problema = await problemaArchivoSubido(ruta, await db.evidenciaInformeMes.count({ where: { storagePath: ruta } }));
  if (problema) throw new ErrorInforme(problema);
  const info = await inspeccionarDocumento(ruta);
  if (!info) throw new ErrorInforme("El archivo no terminó de subirse. Vuelva a subirlo.");
  if (info.tamano > TOPE_EVIDENCIA_BYTES) {
    await deleteDocumento(ruta).catch(() => {});
    throw new ErrorInforme(`El archivo pesa más de ${TOPE_EVIDENCIA_MB} MB: redúzcalo o divídalo antes de subirlo.`);
  }
  const nombre = (typeof datos.nombre === "string" && datos.nombre.trim()) || ruta.slice(ruta.lastIndexOf("/") + 1);
  await db.$transaction([
    db.evidenciaInformeMes.deleteMany({ where: { expedienteId, periodo: clave, obligacionId: o.id, sinActividad: true } }),
    db.evidenciaInformeMes.create({
      data: { expedienteId, periodo: clave, obligacionId: o.id, storagePath: ruta, nombre: nombre.slice(0, 250), mimeType: tipoPorExtension(nombre), tamano: info.tamano, subidoPorId: usuarioId },
    }),
  ]);
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_EVIDENCIA",
    `Cargó la evidencia «${nombre}» de la obligación n.º ${o.orden} del mes ${numero} (${etiquetaRangoPeriodo(periodo)}) [${clave}].`,
    usuarioId
  );
  await organizarTrasRegistro({ tipo: "contrato", id: expedienteId }).catch((err) => console.error("organizarTrasRegistro (evidencia):", err));
}

/** El contratista marca una obligación «sin actividad» este mes, con la nota que lo explica (no debe tener archivos). */
export async function marcarSinActividad(expedienteId: string, clave: string, datos: { obligacionId: unknown; nota: unknown }, usuarioId: string) {
  const { numero, periodo } = await exigirContratistaEditando(expedienteId, clave, usuarioId);
  const o = await obligacionDe(expedienteId, datos.obligacionId);
  const nota = typeof datos.nota === "string" ? datos.nota.trim() : "";
  if (nota.length < LARGO_MINIMO_NOTA) throw new ErrorInforme(`Explique en una nota (mínimo ${LARGO_MINIMO_NOTA} caracteres) por qué no hubo actividad.`);
  const archivos = await db.evidenciaInformeMes.count({ where: { expedienteId, periodo: clave, obligacionId: o.id, sinActividad: false } });
  if (archivos > 0) throw new ErrorInforme("Esta obligación ya tiene evidencias este mes: quítelas antes de marcarla sin actividad.", 409);
  await db.$transaction([
    db.evidenciaInformeMes.deleteMany({ where: { expedienteId, periodo: clave, obligacionId: o.id, sinActividad: true } }),
    db.evidenciaInformeMes.create({ data: { expedienteId, periodo: clave, obligacionId: o.id, sinActividad: true, nota: nota.slice(0, 2000), subidoPorId: usuarioId } }),
  ]);
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_EVIDENCIA",
    `Marcó «sin actividad» la obligación n.º ${o.orden} del mes ${numero} (${etiquetaRangoPeriodo(periodo)}) [${clave}]: ${nota}`,
    usuarioId
  );
}

/** El contratista quita una evidencia o la marca de «sin actividad» (y el archivo del almacenamiento). */
export async function quitarEvidencia(expedienteId: string, clave: string, evidenciaId: unknown, usuarioId: string) {
  const { numero, periodo } = await exigirContratistaEditando(expedienteId, clave, usuarioId);
  if (typeof evidenciaId !== "string") throw new ErrorInforme("Falta la evidencia.");
  const ev = await db.evidenciaInformeMes.findFirst({
    where: { id: evidenciaId, expedienteId, periodo: clave },
    select: { id: true, storagePath: true, nombre: true, sinActividad: true, obligacion: { select: { orden: true } } },
  });
  if (!ev) throw new ErrorInforme("Esa evidencia ya no está.", 404);
  await db.evidenciaInformeMes.delete({ where: { id: ev.id } });
  if (ev.storagePath) await deleteDocumento(ev.storagePath).catch((err) => console.error("quitarEvidencia: no se borró el archivo", err));
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_EVIDENCIA",
    `${ev.sinActividad ? "Quitó la marca «sin actividad» de" : `Quitó la evidencia «${ev.nombre ?? "archivo"}» de`} la obligación n.º ${ev.obligacion.orden} del mes ${numero} (${etiquetaRangoPeriodo(periodo)}) [${clave}].`,
    usuarioId
  );
}

/** El ZIP de evidencias del mes para SECOP II: una carpeta por obligación y un índice. */
export async function zipEvidencias(expedienteId: string, clave: string): Promise<{ contenido: Buffer; nombre: string; archivos: number }> {
  const e = await contrato(expedienteId);
  const { periodo, numero } = periodoDe(e, clave);
  const [obligaciones, evidencias] = await Promise.all([obligacionesDelContrato(expedienteId), evidenciasDelMes(expedienteId, clave)]);
  const zip = new JSZip();
  zip.file(
    "00 - Indice.txt",
    indiceEvidencias(
      { contrato: e.codigoProceso ?? e.numero, contratista: e.contratista?.nombreORazonSocial ?? "—", mes: `${numero} (${etiquetaRangoPeriodo(periodo)})` },
      obligaciones,
      evidencias
    )
  );
  let archivos = 0;
  for (const o of obligaciones) {
    const carpeta = carpetaObligacion(o.orden, o.texto);
    const usados = new Set<string>();
    for (const ev of evidencias.filter((x) => x.obligacionId === o.id && x.storagePath)) {
      zip.file(`${carpeta}/${nombreSinRepetir(ev.nombre ?? "archivo", usados)}`, await descargarDocumento(ev.storagePath!));
      archivos++;
    }
  }
  const contenido = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const base = (e.codigoProceso ?? e.numero).replace(/[^A-Za-z0-9-]/g, "_");
  return { contenido, nombre: `Evidencias-${base}-mes-${String(numero).padStart(2, "0")}.zip`, archivos };
}
