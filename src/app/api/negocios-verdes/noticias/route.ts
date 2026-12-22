import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { eliminar, subir } from "@/lib/almacen";
import { nombreArchivo } from "@/lib/carpetas-almacen";
import { BUCKET_NEGOCIOS_VERDES } from "@/lib/negocios-verdes";
import { auditarNV, exigirPermisoNV } from "@/lib/negocios-verdes-api";
import { tipoImagenPorFirma } from "@/lib/negocios-verdes-imagen";
import { refrescarSitioNV } from "@/lib/negocios-verdes-admin";
import { slugNoticiaNV, validarNoticiaNV } from "@/lib/negocios-verdes-noticias";

export const runtime = "nodejs";

function topeMb(): number {
  const mb = Number(process.env.ALMACEN_MAX_MB);
  return Number.isFinite(mb) && mb > 0 ? mb : 2;
}

async function guardarImagen(archivo: File): Promise<string | { error: string }> {
  if (archivo.size > topeMb() * 1024 * 1024) return { error: `La imagen supera ${topeMb()} MB.` };
  const contenido = Buffer.from(await archivo.arrayBuffer());
  const tipo = tipoImagenPorFirma(contenido);
  if (!tipo) return { error: "Solo se aceptan imágenes JPG, PNG o WebP." };
  const base = nombreArchivo(archivo.name || "imagen").replace(/\.[A-Za-z0-9]+$/, "").slice(0, 60) || "imagen";
  const ruta = `noticias/${Date.now()}-${base}.${tipo.extension}`;
  await subir(BUCKET_NEGOCIOS_VERDES, ruta, contenido, tipo.mime);
  return ruta;
}

/**
 * Crea (sin `id`) o edita (con `id`) una noticia. Multipart: titulo, resumen, contenido, enlaceUrl,
 * fecha (AAAA-MM-DD), publicada ("true"/"false"), imagen (archivo, opcional) y quitarImagen ("true").
 */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Datos incompletos." }, { status: 400 });
  const id = typeof form.get("id") === "string" && form.get("id") ? String(form.get("id")) : null;
  const acceso = await exigirPermisoNV(id ? "ACTUALIZAR" : "CREAR");
  if ("error" in acceso) return acceso.error;

  const campo = (k: string) => (typeof form.get(k) === "string" ? String(form.get(k)) : "");
  const datos = validarNoticiaNV({ titulo: campo("titulo"), resumen: campo("resumen"), contenido: campo("contenido"), enlaceUrl: campo("enlaceUrl"), fecha: campo("fecha"), publicada: campo("publicada") !== "false" });
  if ("error" in datos) return NextResponse.json(datos, { status: 400 });

  const antes = id ? await db.nvNoticia.findUnique({ where: { id } }) : null;
  if (id && !antes) return NextResponse.json({ error: "La noticia ya no existe." }, { status: 404 });

  let imagenRuta = antes?.imagenRuta ?? null;
  const archivo = form.get("imagen");
  if (archivo && typeof archivo !== "string" && archivo.size > 0) {
    const ruta = await guardarImagen(archivo);
    if (typeof ruta !== "string") return NextResponse.json(ruta, { status: 400 });
    imagenRuta = ruta;
  } else if (campo("quitarImagen") === "true") {
    imagenRuta = null;
  }

  const slug = antes && antes.titulo === datos.titulo ? antes.slug : await slugNoticiaNV(datos.titulo, id ?? undefined);
  const n = antes
    ? await db.nvNoticia.update({ where: { id: antes.id }, data: { ...datos, slug, imagenRuta } })
    : await db.nvNoticia.create({ data: { ...datos, slug, imagenRuta, creadoPorId: acceso.session.userId } });
  if (antes?.imagenRuta && antes.imagenRuta !== imagenRuta) await eliminar(BUCKET_NEGOCIOS_VERDES, [antes.imagenRuta]).catch(() => {});

  await auditarNV({
    entidad: "NvNoticia",
    entidadId: n.id,
    accion: antes ? "MODIFICA" : "CREA",
    usuarioId: acceso.session.userId,
    detalle: `${acceso.session.nombre} ${antes ? "editó" : "publicó"} la noticia «${n.titulo}» del sitio de Negocios Verdes`,
  });
  refrescarSitioNV();
  return NextResponse.json({ ok: true, id: n.id, slug: n.slug });
}

/** ?id=<id> elimina la noticia y su imagen del NAS. */
export async function DELETE(req: NextRequest) {
  const acceso = await exigirPermisoNV("ELIMINAR");
  if ("error" in acceso) return acceso.error;
  const n = await db.nvNoticia.delete({ where: { id: req.nextUrl.searchParams.get("id") ?? "" } }).catch(() => null);
  if (!n) return NextResponse.json({ error: "La noticia ya no existe." }, { status: 404 });
  if (n.imagenRuta) await eliminar(BUCKET_NEGOCIOS_VERDES, [n.imagenRuta]).catch(() => {});
  await auditarNV({ entidad: "NvNoticia", entidadId: n.id, accion: "ELIMINA", usuarioId: acceso.session.userId, detalle: `${acceso.session.nombre} eliminó la noticia «${n.titulo}» del sitio de Negocios Verdes` });
  refrescarSitioNV();
  return NextResponse.json({ ok: true });
}
