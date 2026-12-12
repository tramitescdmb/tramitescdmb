import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { Mail, ShieldCheck, ExternalLink, HelpCircle, ListChecks, BookOpen } from "lucide-react";
import { CorrespondenciaTabs } from "@/components/CorrespondenciaTabs";
import { MigaSgdea } from "@/components/sgdea/Miga";
import { AccesosRapidosExpediente } from "@/components/AccesosRapidosExpediente";
import { accesosExpediente } from "@/lib/accesos-expediente";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeRadicar, puedeDistribuir, puedeAdministrarArchivo } from "@/lib/permisos";
import { fondoHistoricoConfigurado } from "@/lib/fondo-historico";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { contarPendientesBuzonSgdea } from "@/lib/firmas-sgdea";
import { pasosFlujoACargo, usuarioFlujo } from "@/lib/flujos";

/** Pantallas de la Administración del SGDEA: allí no se trabaja con expedientes, así que no llevan sus accesos rápidos. */
const RUTAS_ADMINISTRACION = [
  "/correspondencia/admin",
  "/correspondencia/matriz-moreq",
  "/correspondencia/manual-demostracion",
  "/correspondencia/bitacora",
  "/correspondencia/copias-seguridad",
  "/correspondencia/almacenamiento",
  "/correspondencia/indicadores-servicio",
  "/correspondencia/cuentas-correo",
  "/correspondencia/ubicaciones",
  "/correspondencia/usuarios",
  "/correspondencia/auditoria",
  "/correspondencia/seguridad",
];

export default async function CorrespondenciaLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) {
    const { ip, userAgent } = datosPeticion(await headers());
    await registrarAuditoriaDoc({
      entidad: "Acceso",
      entidadId: "correspondencia",
      accion: "ACCESO_DENEGADO",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `${session.nombre} intentó entrar al módulo de correspondencia sin tener un rol asignado`,
    });
    redirect("/");
  }

  const permitido = {
    bandeja: true,
    expedientes: puedeAccederCorrespondencia(permisos),
    radicar: puedeRadicar(permisos),
    distribuir: puedeDistribuir(permisos),
    admin: puedeAdministrarArchivo(permisos),
    administradorSistema: permisos.esAdmin,
    fondoHistorico: fondoHistoricoConfigurado(),
  };
  const [pendientesFirma, pasosFlujo] = await Promise.all([
    contarPendientesBuzonSgdea(session.userId),
    usuarioFlujo(session.userId, permisos).then(pasosFlujoACargo).then((l) => l.length),
  ]);
  const accesos = accesosExpediente(permisos, "SGDEA");

  return (
    <div className="space-y-4">
      <a
        href="#contenido-sgdea"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-cdmb-700 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Saltar al contenido
      </a>
      <div className="encabezado-modulo">
        <div className="flex flex-wrap items-center gap-2">
          <Mail className="h-6 w-6 flex-none text-cdmb-600" aria-hidden />
          <h1 className="text-xl font-semibold text-stone-900">SGDEA — Correspondencia y Archivo</h1>
          <span className="flex items-center gap-1 rounded-sm bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" aria-hidden />
            Radicado inalterable
          </span>
          <div className="ml-auto">
            <AccesosRapidosExpediente
              nuevos={accesos.nuevos}
              listados={accesos.listados}
              propio={accesos.propio}
              ocultarEn={RUTAS_ADMINISTRACION}
            />
          </div>
          <Link
            href="/correspondencia/ayuda"
            aria-label="Ayuda — documento de referencia técnica del SGDEA"
            className="flex flex-none items-center gap-1.5 rounded-md border border-cdmb-200 bg-white px-2.5 py-1 text-xs font-semibold text-cdmb-700 shadow-sm transition hover:border-cdmb-400 hover:bg-cdmb-50"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden />
            Ayuda
          </Link>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <a
            href="/pqrsd"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline"
          >
            <ExternalLink className="h-3 w-3" aria-hidden />
            Ver formulario público de PQRSD
          </a>
          <Link
            prefetch={false}
            href="/correspondencia/matriz-moreq"
            className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline"
          >
            <ListChecks className="h-3 w-3" aria-hidden />
            Matriz de cumplimiento MoReq
          </Link>
          {permisos.esAdmin && (
            <Link
              prefetch={false}
              href="/correspondencia/manual-demostracion"
              className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline"
            >
              <BookOpen className="h-3 w-3" aria-hidden />
              Manual de demostración
            </Link>
          )}
        </div>
      </div>

      <div className="encabezado-modulo">
        <CorrespondenciaTabs permitido={permitido} pendientesFirma={pendientesFirma} pasosFlujo={pasosFlujo} />
      </div>

      <div className="encabezado-modulo">
        <MigaSgdea />
      </div>

      <div id="contenido-sgdea">{children}</div>
    </div>
  );
}
