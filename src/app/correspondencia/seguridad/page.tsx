import { redirect } from "next/navigation";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { SeguridadFormulario } from "@/components/admin/SeguridadFormulario";
import { AccesoRestringido } from "@/components/AccesoRestringido";

export default async function SeguridadSgdeaPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    return <AccesoRestringido titulo="Seguridad" quien="administrador del SGDEA" volverHref="/correspondencia" volverLabel="Volver al SGDEA" />;
  }
  const sp = await searchParams;
  const config = await getConfiguracionSitio();
  return <SeguridadFormulario config={config} volver="/correspondencia/seguridad" ok={sp.ok} error={sp.error} />;
}
