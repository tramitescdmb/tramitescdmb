/** Panel de Negocios Verdes: catálogo de categorías de fácil búsqueda y clasificación automática. */
import { db } from "@/lib/db";
import { CATEGORIAS_BUSQUEDA_NV, SLUG_OTROS_NV, clasificarNegocioNV, type CategoriaBusquedaCatalogo } from "@/lib/negocios-verdes-categorias-busqueda";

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

const aFila = (c: CategoriaBusquedaCatalogo, orden: number) => ({
  nombre: c.nombre,
  slug: c.slug,
  icono: c.icono,
  categoriaOficial: c.categoriaOficial || null,
  subcategoriaOficial: c.subcategoriaOficial || null,
  actividadOficial: c.actividadOficial || null,
  orden,
});

async function cargarCatalogo(): Promise<number> {
  const existentes = await db.nvCategoriaBusqueda.findMany({ select: { slug: true, orden: true } });
  let creadas = 0;
  if (existentes.length === 0) {
    creadas = (await db.nvCategoriaBusqueda.createMany({ data: CATEGORIAS_BUSQUEDA_NV.map((c, i) => aFila(c, (i + 1) * 10)), skipDuplicates: true })).count;
  } else if (!existentes.some((e) => e.slug === SLUG_OTROS_NV)) {
    // Catálogo cargado antes de que existiera «Otros negocios verdes»: se agregan solo las categorías
    // que faltan (las del Excel que el panel haya eliminado no se vuelven a crear, porque ya hubo carga
    // inicial; aquí solo faltan las agregadas después). Para ocultar «Otros», desactivarla, no eliminarla.
    const slugs = new Set(existentes.map((e) => e.slug));
    const desdeOtros = CATEGORIAS_BUSQUEDA_NV.findIndex((c) => c.slug === "educacion-y-consultoria-ambiental");
    const max = Math.max(0, ...existentes.map((e) => e.orden));
    const faltan = CATEGORIAS_BUSQUEDA_NV.slice(desdeOtros).filter((c) => !slugs.has(c.slug));
    creadas = (await db.nvCategoriaBusqueda.createMany({ data: faltan.map((c, i) => aFila(c, max + (i + 1) * 10)), skipDuplicates: true })).count;
  }
  if (creadas > 0) await clasificar(false);
  return creadas;
}

/** Si un negocio quedó sin ninguna categoría de búsqueda, le asigna la que proponga el clasificador. */
export async function asegurarCategoriaNegocioNV(negocioIds: string[]): Promise<void> {
  if (negocioIds.length === 0) return;
  await asegurarCatalogoBusquedaNV();
  const sin = await db.nvNegocio.count({ where: { id: { in: negocioIds }, categoriasBusqueda: { none: {} } } });
  if (sin > 0) await clasificar(false, negocioIds);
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

async function clasificar(todos: boolean, soloIds?: string[]): Promise<ResultadoClasificarNV> {
  const [catalogo, negocios] = await Promise.all([
    db.nvCategoriaBusqueda.findMany({ select: { id: true, slug: true } }),
    db.nvNegocio.findMany({
      where: { ...(todos ? {} : { categoriasBusqueda: { none: {} } }), ...(soloIds ? { id: { in: soloIds } } : {}) },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, producto: true, actividades: { select: { actividad: { select: { slug: true } } } } },
    }),
  ]);
  const idPorSlug = new Map(catalogo.map((c) => [c.slug, c.id]));
  // Si «Otros negocios verdes» fue eliminada del panel, lo que no encaje queda sin categoría.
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
