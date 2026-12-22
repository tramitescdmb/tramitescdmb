import { redirect } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { db } from "@/lib/db";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { puedeCrearSolicitudContrato } from "@/lib/gecon-solicitud";
import { FormularioSolicitudContrato } from "@/components/gecon/SolicitudContratoAcciones";

export default async function NuevaSolicitudContratoPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeCrearSolicitudContrato(permisos)) {
    return (
      <AccesoRestringido
        titulo={permisos.dependenciaId ? "Solo la Unidad Gestora crea solicitudes" : "Su ficha no tiene dependencia"}
        volverHref="/contratacion/prestacion-servicios"
        volverLabel="Volver a Prestación de servicios"
      />
    );
  }
  const dependencia = await db.dependencia.findUnique({ where: { id: permisos.dependenciaId! }, select: { nombre: true } });

  return (
    <section className="space-y-4">
      <TituloSeccion icon={FilePlus2} descripcion="Contratación directa de prestación de servicios profesionales y de apoyo a la gestión (A-BS-PR29).">
        Nueva solicitud de prestación de servicios
      </TituloSeccion>
      <Panel>
        <FormularioSolicitudContrato dependencia={dependencia?.nombre ?? "—"} />
      </Panel>
      <p className="text-xs text-stone-500">
        Después de crearla carga el RT (A-BS-FO85) y la solicitud de personal idóneo (A-BS-FO86), que firma el jefe, y los documentos del oferente.
        Talento Humano carga la certificación de personal y, si es un proyecto de inversión, el Banco de Programas y Proyectos carga su certificación.
        Cuando no falte nada, la radica a la Oficina de Contratación.
      </p>
    </section>
  );
}
