/**
 * Noticias del sitio público de Negocios Verdes: lectura para el inicio y la página de cada noticia,
 * y validación de lo que llega del panel.
 */
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { slugNV, urlExternaSegura, urlImagenNV } from "@/lib/negocios-verdes";
import { ETIQUETA_CACHE_NV } from "@/lib/negocios-verdes-data";

export type NoticiaPublicaNV = {
  id: string;
  titulo: string;
  slug: string;
  resumen: string;
  contenido: string | null;
  imagenUrl: string | null;
  enlaceUrl: string | null;
  fecha: string;
};

const SELECT = { id: true, titulo: true, slug: true, resumen: true, contenido: true, imagenRuta: true, enlaceUrl: true, fechaPublicacion: true } as const;

type FilaNoticia = { id: string; titulo: string; slug: string; resumen: string; contenido: string | null; imagenRuta: string | null; enlaceUrl: string | null; fechaPublicacion: Date };

function aPublica(n: FilaNoticia): NoticiaPublicaNV {
  return { id: n.id, titulo: n.titulo, slug: n.slug, resumen: n.resumen, contenido: n.contenido, imagenUrl: urlImagenNV(n.imagenRuta), enlaceUrl: n.enlaceUrl, fecha: n.fechaPublicacion.toISOString() };
}

/** Noticias publicadas cuya fecha ya llegó, de la más reciente a la más antigua. */
export const listarNoticiasPublicasNV = unstable_cache(
  async (limite = 60): Promise<NoticiaPublicaNV[]> => {
    const filas = await db.nvNoticia.findMany({ where: { publicada: true, fechaPublicacion: { lte: new Date() } }, orderBy: { fechaPublicacion: "desc" }, take: limite, select: SELECT });
    return filas.map(aPublica);
  },
  ["nv-noticias-publicas"],
  { revalidate: 60, tags: [ETIQUETA_CACHE_NV] }
);

export async function noticiaPublicaPorSlug(slug: string): Promise<NoticiaPublicaNV | null> {
  const n = await db.nvNoticia.findFirst({ where: { slug, publicada: true, fechaPublicacion: { lte: new Date() } }, select: SELECT });
  return n ? aPublica(n) : null;
}

/** Fecha corta en español con la zona de Bogotá: «9 de diciembre de 2026». */
export function fechaNoticiaNV(iso: string): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Bogota" }).format(new Date(iso));
}

export type DatosNoticiaNV = { titulo: string; resumen: string; contenido: string | null; enlaceUrl: string | null; fechaPublicacion: Date; publicada: boolean };

/** Valida el formulario del panel. Devuelve los datos limpios o el mensaje de error. */
export function validarNoticiaNV(b: Record<string, unknown>): DatosNoticiaNV | { error: string } {
  const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const titulo = texto(b.titulo, 180);
  const resumen = texto(b.resumen, 400);
  const contenido = texto(b.contenido, 20000) || null;
  if (titulo.length < 3) return { error: "Escriba el título de la noticia." };
  if (resumen.length < 10) return { error: "Escriba un resumen de al menos 10 caracteres." };
  const enlaceCrudo = texto(b.enlaceUrl, 500);
  const enlaceUrl = enlaceCrudo ? urlExternaSegura(enlaceCrudo) : null;
  if (enlaceCrudo && !enlaceUrl) return { error: "El enlace no es una dirección web válida." };
  // La fecha llega como AAAA-MM-DD; se guarda a mediodía de Bogotá para que no cambie de día.
  const f = texto(b.fecha, 10);
  let fechaPublicacion = new Date();
  if (f) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return { error: "La fecha no es válida." };
    fechaPublicacion = new Date(`${f}T12:00:00-05:00`);
    if (Number.isNaN(fechaPublicacion.getTime())) return { error: "La fecha no es válida." };
  }
  return { titulo, resumen, contenido, enlaceUrl, fechaPublicacion, publicada: b.publicada !== false };
}

/** Slug único a partir del título (agrega -2, -3… si ya existe). */
export async function slugNoticiaNV(titulo: string, excluirId?: string): Promise<string> {
  const base = slugNV(titulo) || "noticia";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const otra = await db.nvNoticia.findUnique({ where: { slug }, select: { id: true } });
    if (!otra || otra.id === excluirId) return slug;
  }
}
