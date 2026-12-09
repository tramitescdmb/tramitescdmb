/** Panel de Negocios Verdes: catálogo de categorías de fácil búsqueda y clasificación automática. */
import { db } from "@/lib/db";
import { CATEGORIAS_BUSQUEDA_NV, clasificarNegocioNV } from "@/lib/negocios-verdes-categorias-busqueda";

/**
 * Carga las categorías del Excel la primera vez (tabla vacía) y en ese momento clasifica los negocios
 * que no tienen ninguna. Después no vuelve a crear nada: lo que el panel edite o elimine se respeta.
 */
let cargaEnCurso: Promise<number> | null = null;

export async function asegurarCatalogoBusquedaNV(): Promise<number> {
  // Si varias páginas piden el catálogo a la vez la primera vez, todas esperan la misma carga
  // (así nadie lista los negocios antes de que queden clasificados).
  if (cargaEnCurso) return cargaEnCurso;
  cargaEnCurso = cargarCatalogo().finally(() => {
    cargaEnCurso = null;
  });
  return cargaEnCurso;
}

async function cargarCatalogo(): Promise<number> {
  if ((await db.nvCategoriaBusqueda.count()) > 0) return 0;
  const r = await db.nvCategoriaBusqueda.createMany({
    data: CATEGORIAS_BUSQUEDA_NV.map((c, i) => ({
      nombre: c.nombre,
      slug: c.slug,
      icono: c.icono,
      categoriaOficial: c.categoriaOficial,
      subcategoriaOficial: c.subcategoriaOficial,
      actividadOficial: c.actividadOficial,
      orden: (i + 1) * 10,
    })),
    skipDuplicates: true,
  });
  if (r.count > 0) await clasificar(false);
  return r.count;
}

export type ResultadoClasificarNV = {
  revisados: number;
  clasificados: number;
  sinCategoria: { id: string; nombre: string; producto: string | null }[];
};

/**
 * Asigna categorías de búsqueda por producto, nombre o actividad oficial. Con `todos` en falso solo
 * toca los negocios que aún no tienen ninguna (no pisa lo que se corrigió a mano).
 */
export async function clasificarNegociosNV({ todos }: { todos: boolean }): Promise<ResultadoClasificarNV> {
  await asegurarCatalogoBusquedaNV();
  return clasificar(todos);
}

async function clasificar(todos: boolean): Promise<ResultadoClasificarNV> {
  const [catalogo, negocios] = await Promise.all([
    db.nvCategoriaBusqueda.findMany({ select: { id: true, slug: true } }),
    db.nvNegocio.findMany({
      where: todos ? {} : { categoriasBusqueda: { none: {} } },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, producto: true, actividades: { select: { actividad: { select: { slug: true } } } } },
    }),
  ]);
  const idPorSlug = new Map(catalogo.map((c) => [c.slug, c.id]));
  const sinCategoria: ResultadoClasificarNV["sinCategoria"] = [];
  const asignaciones: { negocioId: string; categoriaId: string }[] = [];
  for (const n of negocios) {
    const r = clasificarNegocioNV({ nombre: n.nombre, producto: n.producto, actividades: n.actividades.map((a) => a.actividad.slug) });
    const ids = r.slugs.map((s) => idPorSlug.get(s)).filter((x): x is string => Boolean(x));
    if (ids.length === 0) sinCategoria.push({ id: n.id, nombre: n.nombre, producto: n.producto });
    for (const categoriaId of ids) asignaciones.push({ negocioId: n.id, categoriaId });
  }
  await db.$transaction(
    async (tx) => {
      if (todos) await tx.nvNegocioCategoriaBusqueda.deleteMany({ where: { negocioId: { in: negocios.map((n) => n.id) } } });
      await tx.nvNegocioCategoriaBusqueda.createMany({ data: asignaciones, skipDuplicates: true });
    },
    { timeout: 60_000 }
  );
  return { revisados: negocios.length, clasificados: negocios.length - sinCategoria.length, sinCategoria };
}

/** Datos de la página «Categorías de búsqueda» del panel. */
export async function categoriasBusquedaAdminNV() {
  await asegurarCatalogoBusquedaNV();
  const [categorias, total, sinCategoria] = await Promise.all([
    db.nvCategoriaBusqueda.findMany({ orderBy: [{ orden: "asc" }, { nombre: "asc" }], include: { _count: { select: { negocios: true } } } }),
    db.nvNegocio.count(),
    db.nvNegocio.findMany({ where: { categoriasBusqueda: { none: {} } }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, producto: true, activo: true } }),
  ]);
  return {
    categorias: categorias.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      slug: c.slug,
      icono: c.icono ?? "",
      categoriaOficial: c.categoriaOficial ?? "",
      subcategoriaOficial: c.subcategoriaOficial ?? "",
      actividadOficial: c.actividadOficial ?? "",
      orden: c.orden,
      activo: c.activo,
      usos: c._count.negocios,
    })),
    total,
    sinCategoria,
  };
}
export type CategoriasBusquedaAdmin = Awaited<ReturnType<typeof categoriasBusquedaAdminNV>>;
