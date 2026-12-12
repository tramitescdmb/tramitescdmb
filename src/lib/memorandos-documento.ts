/**
 * Arma el documento de un memorando (DE / PARA, cuerpo, firmas, Proyectó / Revisó y datos de
 * verificación) tal como se ve en pantalla y en el PDF. Lo usan la ficha del memorando y la descarga
 * de sus expedientes, para que el PDF archivado sea el mismo que ve el usuario.
 */
import type { Prisma } from "@/generated/prisma/client";
import { numeroDeMemorando } from "@/lib/memorandos";
import { fechaLargaMemorando, leerDatosMemorando, CIUDAD_MEMORANDO, type PersonaMemorando, type ResponsableMemorando } from "@/lib/memorandos-formato";
import { CALIDADES_COFIRMA_MEMORANDO } from "@/lib/memorandos-envio";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";
import { urlVerificacion } from "@/lib/rotulo";
import { formatearFechaHora } from "@/lib/fecha";
import { etiquetaFormatoFirma } from "@/lib/firma-proveedor";
import type { DatosDocumentoMemorando, FirmaMemorandoDoc, ResponsableDoc } from "@/components/memorandos/DocumentoMemorando";

export const SELECT_PERSONA_MEMORANDO = {
  id: true,
  nombre: true,
  dependenciaId: true,
  denominacionEmpleo: true,
  denominacionComplemento: true,
  denominacionEncargo: true,
  sexo: true,
  rolesContratacion: true,
} as const satisfies Prisma.UsuarioSelect;

/** Campos que necesita armarDocumentoMemorando. */
export const SELECT_DOCUMENTO_MEMORANDO = {
  id: true,
  radicado: true,
  anio: true,
  asunto: true,
  contenido: true,
  fechaRadicacion: true,
  datosMemorando: true,
  dependenciaOrigenId: true,
  radicadoPorId: true,
  dependenciaOrigen: { select: { nombre: true } },
  dependenciaDestino: { select: { nombre: true } },
  radicadoPor: { select: SELECT_PERSONA_MEMORANDO },
  firmas: {
    select: {
      id: true,
      usuarioId: true,
      calidad: true,
      fechaHora: true,
      hashContenido: true,
      formato: true,
      selloTiempoEn: true,
      selloTiempoFuente: true,
      cargoAlFirmar: true,
      usuario: { select: SELECT_PERSONA_MEMORANDO },
    },
    orderBy: { fechaHora: "asc" },
  },
  solicitudesFirma: {
    where: { rol: "FIRMA", calidad: { in: [...CALIDADES_COFIRMA_MEMORANDO] } },
    orderBy: { asignadoEn: "asc" },
    select: { id: true, usuarioAsignadoId: true, calidad: true, estado: true, comentario: true, usuarioAsignado: { select: { nombre: true } } },
  },
  distribuciones: {
    orderBy: { fechaAsignacion: "asc" },
    select: { activa: true, usuarioId: true, fechaAcuse: true, instrucciones: true, usuario: { select: SELECT_PERSONA_MEMORANDO } },
  },
} as const satisfies Prisma.ComunicacionSelect;

export type MemorandoParaDocumento = Prisma.ComunicacionGetPayload<{ select: typeof SELECT_DOCUMENTO_MEMORANDO }>;

const ETIQUETA_CALIDAD: Record<string, string> = { PRINCIPAL: "Firmante principal", PROYECTO: "Proyectó", REVISO: "Revisó" };

type Calidad = "PROYECTO" | "REVISO";

type FirmaDeMemorando = MemorandoParaDocumento["firmas"][number];

/** Metadatos de una firma (nombre, cargo al firmar, calidad, fecha, huella, formato y sello) para el documento. */
export function metadatosFirmaMemorando(f: FirmaDeMemorando | null): FirmaMemorandoDoc | null {
  return f
    ? {
        id: f.id,
        nombre: f.usuario.nombre,
        cargo: f.cargoAlFirmar || cargoDelFirmante(f.usuario, "SGDEA"),
        calidad: ETIQUETA_CALIDAD[f.calidad ?? "PRINCIPAL"] ?? null,
        fecha: formatearFechaHora(f.fechaHora),
        hash: f.hashContenido,
        formato: etiquetaFormatoFirma(f.formato),
        sello: f.selloTiempoEn ? `${f.selloTiempoFuente ?? "Sello de tiempo"} — ${formatearFechaHora(f.selloTiempoEn)}` : null,
      }
    : null;
}

/** Firma principal: la de quien envió el memorando (o la primera, en los muy antiguos). */
export function firmaPrincipalMemorando<T extends { usuarioId: string }>(firmas: T[], radicadoPorId: string | null): T | null {
  return firmas.find((f) => f.usuarioId === radicadoPorId) ?? firmas[0] ?? null;
}

/** `base`: dirección de la plataforma, para el enlace de verificación de la firma. */
export async function armarDocumentoMemorando(c: MemorandoParaDocumento, base: string): Promise<DatosDocumentoMemorando> {
  const guardado = leerDatosMemorando(c.datosMemorando);
  const firma = firmaPrincipalMemorando(c.firmas, c.radicadoPorId);
  const persona = (u: MemorandoParaDocumento["distribuciones"][number]["usuario"] | null | undefined, cargo?: string | null): PersonaMemorando | null =>
    u ? { nombre: u.nombre, cargo: cargo || cargoDelFirmante(u, "SGDEA") } : null;
  const primerDestinatario = c.distribuciones.find((d) => d.usuario)?.usuario ?? null;

  const firmaDe = (usuarioId: string) => c.firmas.find((f) => f.usuarioId === usuarioId) ?? null;
  // Una firma rechazada se reemplaza si después se pide de nuevo: se toma la solicitud más reciente de cada persona.
  const solicitudDePersona = (calidad: Calidad, usuarioId: string) => c.solicitudesFirma.filter((x) => x.calidad === calidad && x.usuarioAsignadoId === usuarioId).at(-1) ?? null;
  // Memorandos viejos (una persona por calidad, sin id guardado): la solicitud más reciente de esa calidad.
  const solicitudDe = (calidad: Calidad) => c.solicitudesFirma.filter((x) => x.calidad === calidad).at(-1) ?? null;
  const estadoDe = (s: MemorandoParaDocumento["solicitudesFirma"][number] | null): string | null => {
    if (!s) return null;
    const f = firmaDe(s.usuarioAsignadoId);
    if (f) return `Firmó electrónicamente el ${formatearFechaHora(f.fechaHora)}`;
    return s.estado === "RECHAZADA" ? "Firma rechazada" : "Pendiente de firma";
  };
  const filaResponsable = (calidad: Calidad, r: ResponsableMemorando, unico: boolean): ResponsableDoc => {
    const s = r.id ? solicitudDePersona(calidad, r.id) : unico ? solicitudDe(calidad) : null;
    return { etiqueta: calidad === "PROYECTO" ? "Proyectó" : "Revisó", persona: { nombre: r.nombre, cargo: r.cargo }, estado: estadoDe(s), firma: s ? metadatosFirmaMemorando(firmaDe(s.usuarioAsignadoId)) : null };
  };
  const proyectos = guardado?.proyectos ?? [];
  const revisores = guardado?.revisores ?? [];
  const responsables: ResponsableDoc[] = [
    ...proyectos.map((r) => filaResponsable("PROYECTO", r, proyectos.length === 1)),
    ...revisores.map((r) => filaResponsable("REVISO", r, revisores.length === 1)),
  ];

  return {
    numero: guardado?.numero ?? (await numeroDeMemorando(c)),
    ciudad: guardado?.ciudad ?? CIUDAD_MEMORANDO,
    fecha: fechaLargaMemorando(c.fechaRadicacion),
    para: guardado?.para ?? persona(primerDestinatario) ?? (c.dependenciaDestino ? { nombre: c.dependenciaDestino.nombre, cargo: "" } : null),
    oficinaPara: guardado?.masivo ? null : c.dependenciaDestino?.nombre ?? null,
    de: guardado?.de ?? persona(c.radicadoPor, firma?.cargoAlFirmar),
    asunto: c.asunto,
    cuerpo: c.contenido ?? "",
    responsables,
    oficina: guardado?.oficina ?? c.dependenciaOrigen?.nombre ?? "",
    firma: metadatosFirmaMemorando(firma),
    verificacion: { radicado: c.radicado, url: urlVerificacion(base, c.radicado), radicadoEn: formatearFechaHora(c.fechaRadicacion) },
  };
}
