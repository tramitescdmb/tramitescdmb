import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { slugNV } from "@/lib/negocios-verdes";
import { auditarNV, exigirPermisoNV } from "@/lib/negocios-verdes-api";
import { refrescarSitioNV } from "@/lib/negocios-verdes-admin";
import { clasificarNegociosNV } from "@/lib/negocios-verdes-categorias-busqueda-admin";

const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Categorías de fácil búsqueda (perfil de configuración).
 * - { accion: "clasificar", todos: boolean }: clasificación automática de los negocios.
 * - si no: crea (sin id) o edita (con id) una categoría.
 */
export async function POST(req: NextRequest) {
  const acceso = await exigirPermisoNV("CONFIGURAR");
  if ("error" in acceso) return acceso.error;
  const b = await req.json().catch(() => ({}) as Record<string, unknown>);

  if (b.accion === "clasificar") {
    const todos = b.todos === true;
    const r = await clasificarNegociosNV({ todos });
    await auditarNV({
      entidad: "NvCategoriaBusqueda",
      entidadId: "clasificacion",
      accion: "MODIFICA",
      usuarioId: acceso.session.userId,
      detalle: `${acceso.session.nombre} clasificó automáticamente ${r.clasificados} de ${r.revisados} negocios ${todos ? "(todos, reemplazando lo anterior)" : "(solo los que no tenían categoría de búsqueda)"}`,
    });
    refrescarSitioNV();
    return NextResponse.json(r);
  }

  const nombre = texto(b.nombre, 120);
  if (!nombre) return NextResponse.json({ error: "Escriba el nombre." }, { status: 400 });
  const slug = slugNV(texto(b.slug, 120) ?? nombre);
  if (!slug) return NextResponse.json({ error: "El nombre no sirve para armar la dirección." }, { status: 400 });
  const orden = Number(b.orden ?? 0);
  const data = {
    nombre,
    slug,
    icono: texto(b.icono, 16),
    categoriaOficial: texto(b.categoriaOficial, 200),
    subcategoriaOficial: texto(b.subcategoriaOficial, 200),
    actividadOficial: texto(b.actividadOficial, 200),
    orden: Number.isFinite(orden) ? Math.max(0, Math.min(9999, Math.trunc(orden))) : 0,
    activo: b.activo !== false,
  };
  const id = typeof b.id === "string" && b.id ? b.id : null;
  try {
    const r = id ? await db.nvCategoriaBusqueda.update({ where: { id }, data }) : await db.nvCategoriaBusqueda.create({ data });
    await auditarNV({ entidad: "NvCategoriaBusqueda", entidadId: r.id, accion: id ? "MODIFICA" : "CREA", usuarioId: acceso.session.userId, detalle: `${acceso.session.nombre} ${id ? "editó" : "creó"} la categoría de búsqueda «${nombre}»${data.activo ? "" : " (inactiva)"}` });
    refrescarSitioNV();
    return NextResponse.json({ id: r.id });
  } catch (e) {
    const codigo = (e as { code?: string }).code;
    if (codigo === "P2002") return NextResponse.json({ error: `Ya existe otra categoría con la dirección «${slug}».` }, { status: 409 });
    if (codigo === "P2025") return NextResponse.json({ error: "La categoría ya no existe." }, { status: 404 });
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 400 });
  }
}

/** ?id=<id>: elimina la categoría (los negocios solo pierden esa etiqueta). */
export async function DELETE(req: NextRequest) {
  const acceso = await exigirPermisoNV("CONFIGURAR");
  if ("error" in acceso) return acceso.error;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const r = await db.nvCategoriaBusqueda.delete({ where: { id }, select: { nombre: true } }).catch(() => null);
  if (!r) return NextResponse.json({ error: "La categoría ya no existe." }, { status: 404 });
  await auditarNV({ entidad: "NvCategoriaBusqueda", entidadId: id, accion: "ELIMINA", usuarioId: acceso.session.userId, detalle: `${acceso.session.nombre} eliminó la categoría de búsqueda «${r.nombre}»` });
  refrescarSitioNV();
  return NextResponse.json({ ok: true });
}
