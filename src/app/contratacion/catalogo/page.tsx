import { redirect } from "next/navigation";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { ListChecks } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAdministrarCatalogoContratacion } from "@/lib/permisos";
import { listarCatalogoRequisitos } from "@/lib/contratacion";
import { TituloSeccion } from "@/components/sgdea/ui";
import { SectionHelp } from "@/components/Field";
import { CatalogoRequisitosAdmin } from "@/components/CatalogoRequisitosAdmin";
import { CatalogoCpsPanel } from "@/components/gecon/CatalogoCpsPanel";
import { planCatalogoCpsActual } from "@/lib/gecon-catalogo-cps";
import { AjustesManualPanel } from "@/components/gecon/AjustesManualPanel";
import { planAjustesManualActual } from "@/lib/gecon-ajustes-manual";

export default async function CatalogoRequisitosPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarCatalogoContratacion(permisos)) {
    return <AccesoRestringido titulo="Catálogo de requisitos" volverHref="/contratacion/panel" volverLabel="Volver al panel" />;
  }

  const [requisitos, planCps, planManual] = await Promise.all([listarCatalogoRequisitos(), planCatalogoCpsActual(), planAjustesManualActual()]);

  return (
    <section className="space-y-4">
      <TituloSeccion icon={ListChecks}>Catálogo de requisitos documentales</TituloSeccion>
      <SectionHelp>
        Define qué documentos se piden en cada etapa (y, opcionalmente, para cada modalidad de
        selección) — orden, si es obligatorio y el código de formato del Manual A-BS-MA01. Los
        cambios se reflejan de inmediato en el checklist de todos los expedientes. En contratación directa CD-CPS el acta de
        inicio se pide con el formato de esos contratos, A-BS-FO112, en lugar del A-BS-FO124 (Manual A-BS-MA01, cap. 7.1).
      </SectionHelp>
      <AjustesManualPanel plan={planManual} />
      <CatalogoCpsPanel plan={planCps} />
      <CatalogoRequisitosAdmin requisitos={requisitos} />
    </section>
  );
}
