import { redirect } from "next/navigation";
import { Network } from "lucide-react";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarGecon } from "@/lib/permisos";
import { listarAprobacionesContrato } from "@/lib/gecon-dependencias-aprobacion";
import { TituloSeccion } from "@/components/sgdea/ui";
import { SectionHelp } from "@/components/Field";
import { DependenciasAprobacionAdmin } from "@/components/DependenciasAprobacionAdmin";

export default async function DependenciasAprobacionPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarGecon(permisos)) {
    return <AccesoRestringido titulo="Dependencias que aprueban" volverHref="/contratacion/panel" volverLabel="Volver al panel" />;
  }
  const { filas, sinConfigurar } = await listarAprobacionesContrato();

  return (
    <section className="space-y-4">
      <TituloSeccion icon={Network}>Dependencias que aprueban contratos</TituloSeccion>
      <SectionHelp>
        El RT y las actas de ejecución los aprueba el Subdirector(a), el Secretario(a) General o el Jefe de Oficina delegado (Manual A-BS-MA01,
        num. 2.7.2 y 7). Los contratos de la Dirección General, Control Interno, ADEI y Control Disciplinario los aprueba la Subdirección
        Administrativa y Financiera. El rol «Jefe de dependencia» ve los contratos de su dependencia, de sus grupos y de las que aquí le
        queden a cargo. Los grupos van siempre con su oficina o subdirección.
      </SectionHelp>
      <DependenciasAprobacionAdmin filas={filas} sinConfigurar={sinConfigurar} />
    </section>
  );
}
