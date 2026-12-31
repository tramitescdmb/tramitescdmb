import { redirect } from "next/navigation";
import { obtenerPermisosUsuario, puedeCargarTasaRetributiva, puedeVerTasaRetributiva, verificarSesion } from "@/lib/permisos";

export async function accesoTasa(): Promise<{ ver: boolean; cargar: boolean }> {
  const session = await verificarSesion();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  return { ver: puedeVerTasaRetributiva(permisos), cargar: puedeCargarTasaRetributiva(permisos) };
}
