import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { Briefcase, ShieldCheck, HelpCircle } from "lucide-react";
import { ContratacionTabs } from "@/components/ContratacionTabs";
import { MigaGecon } from "@/components/MigaGecon";
import { BotonSubirInicio } from "@/components/BotonSubirInicio";
import { AccesosRapidosExpediente } from "@/components/AccesosRapidosExpediente";
import { accesosExpediente } from "@/lib/accesos-expediente";
import { esSoloOferente, verificarSesion as getSession } from "@/lib/permisos";
import { contarPendientesBuzonContratacion, contarRechazosPorAtender } from "@/lib/solicitudes-firma";
import { contarInformesPorRadicarPropios } from "@/lib/contratacion-panel";
import { obtenerPermisosUsuario, tieneRolContratacion, veCuentasPorPagar, puedeAccederContratacion, puedeGestionarContratistas, puedeVerRegistroContratistas, puedeAdministrarContratacion, puedeAdministrarGecon, puedeAdministrarCatalogoContratacion, puedeCrearExpedienteContractual, puedeVerTableroContratos } from "@/lib/permisos";
import { participaEnSolicitudes, puedeCrearSolicitudContrato } from "@/lib/gecon-solicitud";
import { contarPendientesSolicitudes } from "@/lib/gecon-solicitudes";
import { resumenPasosACargo, usuarioFlujo } from "@/lib/flujos";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { puedeVerSeguimientoCdCps, sinEnlaceSecopDe } from "@/lib/gecon-seguimiento";
import { contarCuentasPorPagar } from "@/lib/gecon-tesoreria";

export default async function ContratacionLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederContratacion(permisos)) redirect("/");
  // El oferente invitado solo ve «Mis documentos» y sus solicitudes, sin las pestañas de GECON (23-dic-2026).
  if (esSoloOferente(permisos)) {
    const ruta = (await headers()).get("x-pathname") ?? "";
    const suya = /^\/contratacion\/prestacion-servicios\/([^/]+)$/.exec(ruta)?.[1];
    if (!ruta.startsWith("/contratacion/mis-documentos") && !(suya && permisos.oferenteDeSolicitudes?.has(suya))) redirect("/contratacion/mis-documentos");
    return (
      <div className="space-y-4">
        <div className="encabezado-modulo">
          <div className="flex flex-wrap items-center gap-2">
            <Briefcase className="h-6 w-6 flex-none text-cdmb-600" aria-hidden />
            <h1 className="text-xl font-semibold text-stone-900">Mis documentos</h1>
            <span className="text-xs text-stone-500">Oferente · CDMB</span>
          </div>
        </div>
        {children}
      </div>
    );
  }
  const accesos = accesosExpediente(permisos, "GECON");
  const prestacionServicios = participaEnSolicitudes(permisos);
  const esTesoreria = tieneRolContratacion(permisos, "TESORERIA");
  const [pendientesFirma, rechazosFirma, informesPorRadicar, solicitudesPendientes, pasosFlujo, sinEnlaceSecop, cuentasPorPagar] = await Promise.all([
    contarPendientesBuzonContratacion(session.userId),
    contarRechazosPorAtender(session.userId, false, "documentoContrato"),
    contarInformesPorRadicarPropios(permisos),
    prestacionServicios ? contarPendientesSolicitudes(permisos).catch(() => 0) : 0,
    // Paso 4: los pasos de flujo a su cargo suman en la insignia del Panel (roja si alguno está vencido).
    Promise.all([usuarioFlujo(session.userId, permisos, "GECON"), getCalendarioLaboral()])
      .then(([u, cal]) => resumenPasosACargo(u, "GECON", cal))
      .catch(() => ({ total: 0, vencidos: 0 })),
    // Contratos sin enlace con SECOP II que le tocan: también suman en la insignia del Panel, en rojo.
    sinEnlaceSecopDe(permisos, session.userId)
      .then((l) => l.length)
      .catch(() => 0),
    // Tesorería: las cuentas aprobadas por pagar suman en la insignia de Prestación de servicios.
    esTesoreria ? contarCuentasPorPagar(permisos).catch(() => 0) : 0,
  ]);

  return (
    <div className="space-y-4">
      <div className="encabezado-modulo">
        <div className="flex flex-wrap items-center gap-2">
          <Briefcase className="h-6 w-6 flex-none text-cdmb-600" aria-hidden />
          <h1 className="text-xl font-semibold text-stone-900">GECON</h1>
          <span className="flex items-center gap-1 rounded-sm bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" aria-hidden />
            Manejador de expedientes digitales
          </span>
          <div className="ml-auto">
            <AccesosRapidosExpediente {...accesos} />
          </div>
          <Link
            href="/contratacion/ayuda"
            aria-label="Ayuda — guía de referencia de GECON"
            className="flex flex-none items-center gap-1.5 rounded-md border border-cdmb-200 bg-white px-2.5 py-1 text-xs font-semibold text-cdmb-700 shadow-sm transition hover:border-cdmb-400 hover:bg-cdmb-50"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden />
            Ayuda
          </Link>
        </div>
      </div>

      <div className="encabezado-modulo">
        <ContratacionTabs
          pendientesFirma={pendientesFirma}
          rechazosFirma={rechazosFirma}
          informesPorRadicar={informesPorRadicar}
          solicitudesPendientes={solicitudesPendientes}
          pasosFlujo={pasosFlujo}
          sinEnlaceSecop={sinEnlaceSecop}
          cuentasPorPagar={cuentasPorPagar}
          permitido={{
            administrar: puedeGestionarContratistas(permisos),
            crearExpediente: puedeCrearExpedienteContractual(permisos),
            catalogo: puedeAdministrarCatalogoContratacion(permisos),
            verContratistas: puedeVerRegistroContratistas(permisos),
            soloAdministrador: puedeAdministrarContratacion(permisos),
            gestion: puedeAdministrarGecon(permisos),
            tableroContratos: puedeVerTableroContratos(permisos),
            administradorSistema: permisos.esAdmin,
            prestacionServicios,
            crearSolicitud: puedeCrearSolicitudContrato(permisos),
            seguimientoCdCps: puedeVerSeguimientoCdCps(permisos),
            cuentasPorPagar: veCuentasPorPagar(permisos),
          }}
        />
      </div>

      <div className="encabezado-modulo">
        <MigaGecon />
      </div>

      <div>{children}</div>
      <BotonSubirInicio />
    </div>
  );
}
