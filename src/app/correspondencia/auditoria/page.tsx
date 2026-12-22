import { redirect } from "next/navigation";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { AuditoriaCuentas, TIPOS_CUENTA } from "@/components/admin/AuditoriaCuentas";
import { AccesoRestringido } from "@/components/AccesoRestringido";

export default async function AuditoriaSgdeaPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    return <AccesoRestringido titulo="Auditoría de cuentas" quien="administrador del SGDEA" volverHref="/correspondencia" volverLabel="Volver al SGDEA" />;
  }
  const { tipo } = await searchParams;
  return <AuditoriaCuentas tipo={tipo} basePath="/correspondencia/auditoria" incluirTramites={false} tipos={TIPOS_CUENTA} />;
}
