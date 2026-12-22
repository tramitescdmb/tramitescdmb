import type { BorradorMemorando, EstadoBorradorMemorando, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { esContratistaFicha, oficinaFicha, SELECT_FICHA_MEMORANDOS, WHERE_CON_OFICINA_FICHA } from "@/lib/memorandos-oficina";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";
import { esGrupoMasivo, type GrupoMasivoMemorando } from "@/lib/memorandos-formato";
import { idsConPermisoMemorandos, PERMISO_ENVIAR_MEMORANDOS, PERMISO_SOLO_BORRADORES, tieneCargoDeMemorandos, type ContextoMemorandos } from "@/lib/memorandos";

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
  /** Otras personas que proyectaron con el autor (el autor siempre queda como «Proyectó»). */
  proyectoIds: string[];
  /** Quienes revisaron el texto. */
  revisoIds: string[];
  /** Quien debe revisarlo y firmarlo (jefe, subdirector o coordinador); define la oficina que lo envía. */
  firmanteId: string | null;
  folios: number;
};

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const id = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 64) : null);
/** Lista de ids sin repetidos (máximo 10); acepta el campo viejo de una sola persona. */
const ids = (lista: unknown, unico?: unknown): string[] =>
  [...new Set((Array.isArray(lista) ? lista : unico ? [unico] : []).map(id).filter((x): x is string => Boolean(x)))].slice(0, 10);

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
    proyectoIds: ids(o.proyectoIds),
    revisoIds: ids(o.revisoIds, o.revisoId),
    firmanteId: id(o.firmanteId),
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

/** Oficina en la que una persona proyecta borradores: la de su ficha (funcionario o contratista). */
export async function oficinaParaBorradores(usuarioId: string): Promise<string | null> {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { ...SELECT_FICHA_MEMORANDOS, activo: true } });
  if (!u?.activo) return null;
  return oficinaFicha(u);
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
  "Para proyectar un memorando debe tener una oficina asignada en su ficha de usuario. Pida al administrador del sistema que lo revise.";

/** Borrador que quien firma puede abrir para revisar, o null. */
export async function borradorParaRevisar(id: string, ctx: Pick<ContextoMemorandos, "firmante" | "dependenciaId" | "origenLibre">) {
  const b = await db.borradorMemorando.findUnique({
    where: { id },
    include: { autor: { select: { id: true, nombre: true } } },
  });
  if (!b || b.estado !== "EN_REVISION" || !puedeRevisarBorrador(ctx, b)) return null;
  return b;
}

export type FirmanteBorrador = { id: string; nombre: string; cargo: string; dependenciaId: string; dependenciaNombre: string; propia: boolean };

/**
 * A quién puede pasar su borrador quien lo proyecta: las personas que firman memorandos en su oficina,
 * en la oficina de la que depende (p. ej. la subdirección de una coordinación) y en las coordinaciones
 * que dependen de la suya. Primero los de su propia oficina. La oficina que envía el memorando es la de
 * quien lo firma.
 */
export async function firmantesParaBorrador(autorId: string, oficinaAutor: string): Promise<FirmanteBorrador[]> {
  const oficina = await db.dependencia.findUnique({ where: { id: oficinaAutor }, select: { id: true, parentId: true } });
  if (!oficina) return [];
  const hijas = await db.dependencia.findMany({ where: { parentId: oficina.id, activo: true }, select: { id: true } });
  const orden = [oficina.id, ...(oficina.parentId ? [oficina.parentId] : []), ...hijas.map((h) => h.id)];
  const [deps, usuarios, porPerfil, soloBorradores] = await Promise.all([
    db.dependencia.findMany({ where: { id: { in: orden }, activo: true }, select: { id: true, nombre: true } }),
    db.usuario.findMany({
      where: { AND: [{ activo: true, id: { not: autorId } }, WHERE_CON_OFICINA_FICHA] },
      select: { ...SELECT_FICHA_MEMORANDOS, id: true, nombre: true, denominacionComplemento: true, denominacionEncargo: true, sexo: true },
      orderBy: { nombre: "asc" },
    }),
    idsConPermisoMemorandos(PERMISO_ENVIAR_MEMORANDOS),
    idsConPermisoMemorandos(PERMISO_SOLO_BORRADORES),
  ]);
  const nombreDep = new Map(deps.map((d) => [d.id, d.nombre]));
  const lista: FirmanteBorrador[] = [];
  for (const u of usuarios) {
    const dep = oficinaFicha(u);
    if (!dep || !nombreDep.has(dep)) continue;
    const firma = !soloBorradores.has(u.id) && (tieneCargoDeMemorandos(u) || (porPerfil.has(u.id) && !esContratistaFicha(u)));
    if (!firma) continue;
    lista.push({ id: u.id, nombre: u.nombre, cargo: cargoDelFirmante(u, "SGDEA"), dependenciaId: dep, dependenciaNombre: nombreDep.get(dep)!, propia: dep === oficina.id });
  }
  // Su oficina primero; dentro de cada oficina, quien la dirige (jefe, subdirector) antes que coordinadores.
  const rango = (c: string) => (/^(director|secretari|subdirector|jef)/i.test(c) ? 0 : 1);
  return lista.sort((a, b) => orden.indexOf(a.dependenciaId) - orden.indexOf(b.dependenciaId) || rango(a.cargo) - rango(b.cargo) || a.nombre.localeCompare(b.nombre));
}
