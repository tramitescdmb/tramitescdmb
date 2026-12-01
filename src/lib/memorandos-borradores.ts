import type { BorradorMemorando, EstadoBorradorMemorando, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { oficinaDeUsuario, selectOficina } from "@/lib/contrato-vigente";
import { esGrupoMasivo, type GrupoMasivoMemorando } from "@/lib/memorandos-formato";
import type { ContextoMemorandos } from "@/lib/memorandos";

/**
 * Borradores de memorando: cualquier persona de una oficina (funcionario o contratista, sin importar su
 * rol) proyecta el memorando y lo pasa a revisión; quien está autorizado a enviar memorandos en esa
 * oficina lo corrige, lo devuelve con una nota o lo firma y envía. El número del memorando se asigna
 * solo al firmar y enviar. Quien lo escribió queda como «Proyectó».
 */

export type DatosBorrador = {
  asunto: string;
  contenido: string;
  masivo: GrupoMasivoMemorando | null;
  dependenciaDestinoId: string | null;
  usuarioDestinoId: string | null;
  plazoRespuestaDias: number | null;
  serieId: string | null;
  subserieId: string | null;
  revisoId: string | null;
  folios: number;
};

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const id = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 64) : null);

/** Lee y limpia los datos de un borrador (del cuerpo de una petición o de la base). */
export function leerDatosBorrador(v: unknown): DatosBorrador {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const masivo = esGrupoMasivo(o.masivo) ? o.masivo : null;
  const plazo = Number(o.plazoRespuestaDias);
  const folios = Number(o.folios);
  return {
    asunto: texto(o.asunto, 500),
    contenido: texto(o.contenido, 100_000),
    masivo,
    dependenciaDestinoId: masivo ? null : id(o.dependenciaDestinoId),
    usuarioDestinoId: masivo ? null : id(o.usuarioDestinoId),
    plazoRespuestaDias: !masivo && Number.isInteger(plazo) && plazo > 0 ? plazo : null,
    serieId: id(o.serieId),
    subserieId: id(o.subserieId),
    revisoId: id(o.revisoId),
    folios: Number.isInteger(folios) && folios > 0 ? Math.min(folios, 9999) : 1,
  };
}

export const ETIQUETA_ESTADO_BORRADOR: Record<EstadoBorradorMemorando, string> = {
  EDICION: "En edición",
  EN_REVISION: "En revisión",
  DEVUELTO: "Devuelto para corregir",
  ENVIADO: "Firmado y enviado",
  DESCARTADO: "Descartado",
};

/** Oficina en la que una persona proyecta borradores: la de su ficha (planta) o la de su contrato vigente (contratista). */
export async function oficinaParaBorradores(usuarioId: string): Promise<string | null> {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { ...selectOficina(), activo: true } });
  if (!u?.activo) return null;
  return oficinaDeUsuario(u);
}

/** Puede revisar, devolver y firmar los borradores de una oficina: quien envía memorandos desde ella. */
export function puedeRevisarBorrador(ctx: Pick<ContextoMemorandos, "firmante" | "dependenciaId" | "origenLibre">, b: Pick<BorradorMemorando, "dependenciaOrigenId">): boolean {
  if (!ctx.firmante) return false;
  return Boolean(ctx.origenLibre) || ctx.dependenciaId === b.dependenciaOrigenId;
}

/** El autor solo edita su borrador mientras está en edición o devuelto. */
export function autorPuedeEditar(b: Pick<BorradorMemorando, "estado">): boolean {
  return b.estado === "EDICION" || b.estado === "DEVUELTO";
}

export function whereBorradoresPorRevisar(ctx: Pick<ContextoMemorandos, "firmante" | "dependenciaId" | "origenLibre">): Prisma.BorradorMemorandoWhereInput | null {
  if (!ctx.firmante) return null;
  if (ctx.origenLibre) return { estado: "EN_REVISION" };
  return ctx.dependenciaId ? { estado: "EN_REVISION", dependenciaOrigenId: ctx.dependenciaId } : null;
}

/** Para la campana: borradores por revisar (quien firma) y avisos al autor (devueltos / ya enviados). */
export async function contarBorradores(usuarioId: string, ctx: Pick<ContextoMemorandos, "firmante" | "dependenciaId" | "origenLibre">) {
  const wRevisar = whereBorradoresPorRevisar(ctx);
  const [porRevisar, devueltos, enviados] = await Promise.all([
    wRevisar ? db.borradorMemorando.count({ where: { ...wRevisar, autorId: { not: usuarioId } } }) : Promise.resolve(0),
    db.borradorMemorando.count({ where: { autorId: usuarioId, estado: "DEVUELTO", avisoAutor: true } }),
    db.borradorMemorando.count({ where: { autorId: usuarioId, estado: "ENVIADO", avisoAutor: true } }),
  ]);
  return { porRevisar, devueltos, enviados };
}

export const TEXTO_SIN_OFICINA_BORRADOR =
  "Para proyectar un memorando debe estar asignado(a) a una oficina: los funcionarios, en su ficha de usuario; los contratistas, por su contrato vigente. Pida al administrador del sistema que lo revise.";

/** Borrador que quien firma puede abrir para revisar, o null. */
export async function borradorParaRevisar(id: string, ctx: Pick<ContextoMemorandos, "firmante" | "dependenciaId" | "origenLibre">) {
  const b = await db.borradorMemorando.findUnique({
    where: { id },
    include: { autor: { select: { id: true, nombre: true } } },
  });
  if (!b || b.estado !== "EN_REVISION" || !puedeRevisarBorrador(ctx, b)) return null;
  return b;
}
