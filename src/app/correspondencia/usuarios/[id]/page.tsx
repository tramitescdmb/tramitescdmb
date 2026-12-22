import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { obtenerPerfilesDeUsuario } from "@/lib/perfiles-usuario";
import { PerfilesUsuario } from "@/components/usuarios/PerfilesUsuario";
import { AccesoRestringido } from "@/components/AccesoRestringido";

export default async function RolesSgdeaUsuarioPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    return <AccesoRestringido titulo="Roles del SGDEA" quien="administrador del SGDEA" volverHref="/correspondencia" volverLabel="Volver al SGDEA" />;
  }
  const { id } = await params;
  const [usuario, datos] = await Promise.all([
    db.usuario.findUnique({ where: { id }, select: { id: true, nombre: true, email: true, rol: true } }),
    obtenerPerfilesDeUsuario(id),
  ]);
  if (!usuario || !datos) notFound();
  const perfilesSgdea = datos.perfiles.filter((p) => p.modulo === "SGDEA");
  const idsSgdea = new Set(perfilesSgdea.map((p) => p.id));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/correspondencia/usuarios" className="inline-flex items-center gap-1 text-sm text-cdmb-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Usuarios y roles del SGDEA
      </Link>
      <header className="rounded-md border border-stone-200 bg-white px-5 py-4">
        <h1 className="text-xl font-semibold text-stone-900">Roles del SGDEA</h1>
        <p className="text-sm text-stone-500">
          {usuario.nombre} · {usuario.email}
        </p>
      </header>
      {usuario.rol === "ADMIN" && (
        <p className="rounded-md border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-800">Administrador del sistema: tiene acceso total al SGDEA sin importar estos roles.</p>
      )}
      <PerfilesUsuario
        usuarioId={usuario.id}
        perfiles={perfilesSgdea}
        asignadosIniciales={datos.asignados.filter((a) => idsSgdea.has(a))}
        excepcionesIniciales={datos.excepciones.filter((e) => e.funcionalidad.startsWith("sgdea."))}
        modulos={["SGDEA"]}
        endpoint={`/api/sgdea/usuarios/${usuario.id}/roles`}
      />
    </div>
  );
}
