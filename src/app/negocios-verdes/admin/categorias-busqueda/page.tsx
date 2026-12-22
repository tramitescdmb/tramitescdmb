import { notFound } from "next/navigation";
import { verificarSesion, obtenerPermisosUsuario } from "@/lib/permisos";
import { puedeConfigurarNV } from "@/lib/negocios-verdes-permisos";
import { categoriasBusquedaAdminNV } from "@/lib/negocios-verdes-categorias-busqueda-admin";
import { CategoriasBusquedaNV } from "@/components/negocios-verdes/admin/CategoriasBusquedaNV";

export const dynamic = "force-dynamic";

/** Categorías de fácil búsqueda del sitio público (perfil de configuración). */
export default async function CategoriasBusquedaNegociosVerdes() {
  const session = await verificarSesion();
  const permisos = session ? await obtenerPermisosUsuario(session.userId) : null;
  if (!permisos || !puedeConfigurarNV(permisos)) notFound();
  return <CategoriasBusquedaNV datos={await categoriasBusquedaAdminNV()} />;
}
