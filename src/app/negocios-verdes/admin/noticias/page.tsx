import { db } from "@/lib/db";
import { verificarSesion, obtenerPermisosUsuario } from "@/lib/permisos";
import { puedeGestionarNV } from "@/lib/negocios-verdes-permisos";
import { urlImagenNV } from "@/lib/negocios-verdes";
import { NoticiasNV } from "@/components/negocios-verdes/admin/NoticiasNV";

export const dynamic = "force-dynamic";

/** «Noticias» del panel: lo que se publica en la sección de noticias del inicio del sitio público. */
export default async function NoticiasNegociosVerdes() {
  const session = await verificarSesion();
  const permisos = session ? await obtenerPermisosUsuario(session.userId) : null;
  const noticias = await db.nvNoticia.findMany({ orderBy: [{ fechaPublicacion: "desc" }, { creadoEn: "desc" }] });
  return (
    <NoticiasNV
      puedeCrear={Boolean(permisos && puedeGestionarNV(permisos, "CREAR"))}
      puedeEditar={Boolean(permisos && puedeGestionarNV(permisos, "ACTUALIZAR"))}
      puedeEliminar={Boolean(permisos && puedeGestionarNV(permisos, "ELIMINAR"))}
      noticias={noticias.map((n) => ({
        id: n.id,
        titulo: n.titulo,
        slug: n.slug,
        resumen: n.resumen,
        contenido: n.contenido ?? "",
        enlaceUrl: n.enlaceUrl ?? "",
        imagenUrl: urlImagenNV(n.imagenRuta),
        fecha: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(n.fechaPublicacion),
        publicada: n.publicada,
      }))}
    />
  );
}
