import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeAdministrarArchivo } from "@/lib/permisos";
import { PestanasPanel } from "@/components/sgdea/PestanasPanel";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  return (
    <div data-tablero className="mx-auto max-w-7xl space-y-4">
      <PestanasPanel esAdmin={puedeAdministrarArchivo(permisos)} />
      {children}
    </div>
  );
}
