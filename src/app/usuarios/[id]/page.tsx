import Link from "next/link";
import { formatearFechaHora } from "@/lib/fecha";
import { BotonSincronizarDirectorio } from "@/components/BotonSincronizarDirectorio";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { getCatalogoTramites } from "@/lib/tramites-data";
import { agruparTramitesPorCategoria } from "@/lib/tramite-categoria";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { estadoVigenciaPassword } from "@/lib/password-policy";
import { EditarUsuarioAccesoForm } from "@/components/EditarUsuarioAccesoForm";
import { personaDesdeUsuario } from "@/lib/usuarios-persona";
import { cargoParaSexo } from "@/lib/cargos";
import { denominacionParaFirma } from "@/lib/denominacion-empleo";
import { obtenerAgendaUsuario } from "@/lib/agenda-landing";
import { MiniPlaneador } from "@/components/inicio/MiniPlaneador";
import { avisosFichaGecon, MODULOS_USUARIO, type ModuloUsuario } from "@/lib/modulos-usuario";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import type { EstadoCuenta } from "@/generated/prisma/client";

const ESTADOS: Record<EstadoCuenta, { etiqueta: string; punto: string; clase: string }> = {
  HABILITADA: { etiqueta: "Habilitada", punto: "bg-emerald-400", clase: "bg-emerald-50 text-emerald-700" },
  DESHABILITADA: { etiqueta: "Deshabilitada", punto: "bg-stone-400", clase: "bg-stone-100 text-stone-500" },
  BLOQUEADA: { etiqueta: "Bloqueada", punto: "bg-red-500", clase: "bg-red-50 text-red-700" },
  SUSPENDIDA: { etiqueta: "Suspendida", punto: "bg-amber-500", clase: "bg-amber-50 text-amber-700" },
};

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}

export default async function EditarUsuarioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.rol !== "ADMIN") redirect("/");

  const { id } = await params;
  const { ok } = await searchParams;
  const [usuario, cargos, tramites, dependencias, config] = await Promise.all([
    db.usuario.findUnique({
      where: { id },
      include: {
        cargoAsignaciones: { include: { cargo: true } },
        tramitesAcceso: { select: { tramiteTipoId: true, nivel: true } },
        seccionesAcceso: { select: { seccion: true } },
      },
    }),
    db.cargo.findMany({ orderBy: { orden: "asc" } }),
    getCatalogoTramites(),
    listarDependenciasActivas(),
    getConfiguracionSitio(),
  ]);
  if (!usuario) notFound();
  const [agenda, rolesAsignados] = await Promise.all([
    obtenerAgendaUsuario(usuario.id, false),
    db.usuarioPerfil.findMany({ where: { usuarioId: usuario.id, perfil: { modulo: { not: "GENERAL" } } }, select: { perfil: { select: { nombre: true } } } }),
  ]);

  const tramitesPorCategoria = agruparTramitesPorCategoria(tramites).map((g) => ({
    etiqueta: g.etiqueta,
    claseBadge: g.clases.badge,
    claseBarra: g.clases.barra,
    items: g.items.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre })),
  }));

  const estado = ESTADOS[usuario.estadoCuenta];
  const avisosGecon = avisosFichaGecon(usuario);
  const cargo =
    denominacionParaFirma(usuario.denominacionEmpleo, usuario.sexo, usuario.denominacionComplemento, usuario.denominacionEncargo) ??
    usuario.cargoAsignaciones.map((uc) => cargoParaSexo(uc.cargo.nombre, usuario.sexo, uc.encargo)).join(", ");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/usuarios" className="inline-flex items-center gap-1 text-sm text-cdmb-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Usuarios
      </Link>

      <header className="flex flex-wrap items-center gap-4 rounded-md border border-stone-200 bg-white px-5 py-4">
        <span
          className={`flex h-12 w-12 flex-none items-center justify-center rounded-full text-base font-semibold ${
            usuario.rol === "ADMIN" ? "bg-violet-100 text-violet-700" : "bg-cdmb-100 text-cdmb-800"
          }`}
        >
          {iniciales(usuario.nombre)}
        </span>
        <div className="min-w-[16rem] flex-1">
          <h1 className="text-xl font-semibold text-stone-900">{usuario.nombre}</h1>
          <p className="text-sm text-stone-500">
            {usuario.cuentaTemporal ? (
              <span className="text-amber-700">Sin usuario de red todavía</span>
            ) : usuario.directorioActivo ? (
              <>
                Usuario de red: <span className="font-medium text-stone-800">{usuario.email}</span>
              </>
            ) : (
              usuario.email
            )}
            {cargo ? ` · ${cargo}` : ""}
          </p>
        </div>
        <BotonSincronizarDirectorio usuarioId={usuario.id} ultima={usuario.sincronizadoDirectorioEn ? formatearFechaHora(usuario.sincronizadoDirectorioEn) : null} />
        <div className="flex basis-full flex-wrap items-center gap-1.5">
          <Link
            href={`/usuarios/${usuario.id}/roles`}
            title={rolesAsignados.map((r) => r.perfil.nombre).join(", ") || "Sin roles"}
            className="inline-flex items-center gap-1.5 rounded bg-acento-200 px-3 py-1.5 text-sm font-semibold text-acento-950 hover:bg-acento-300"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden />
            Roles
            <span className="rounded-sm bg-white/25 px-1.5 text-xs">{rolesAsignados.length}</span>
          </Link>
          <span className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium ${estado.clase}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${estado.punto}`} aria-hidden />
            {estado.etiqueta}
          </span>
          <span className={`rounded-sm px-2.5 py-1 text-xs font-medium ${usuario.rol === "ADMIN" ? "bg-violet-50 text-violet-700" : "bg-stone-100 text-stone-600"}`}>
            {usuario.rol === "ADMIN" ? "Administrador" : "Funcionario"}
          </span>
          {usuario.directorioActivo && (
            <span className="rounded-sm bg-cdmb-50 px-2.5 py-1 text-xs font-medium text-cdmb-700" title="Ingresa con las credenciales de la red CDMB, no con una contraseña local">
              Directorio activo
            </span>
          )}
          {usuario.cuentaTemporal && (
            <span className="rounded-sm bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700" title="Pasa al directorio activo cuando su cédula exista en el dominio">
              Cuenta temporal
            </span>
          )}
        </div>
      </header>

      {ok && <div className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{ok}</div>}

      {avisosGecon.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
          <ul className="space-y-0.5">
            {avisosGecon.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}

      <EditarUsuarioAccesoForm
        key={`${usuario.id}-${usuario.sincronizadoDirectorioEn?.getTime() ?? 0}-${usuario.email}`}
        usuarioId={usuario.id}
        usuarioRed={usuario.email}
        personaActual={personaDesdeUsuario(usuario)}
        directorioActivo={usuario.directorioActivo}
        rolActual={usuario.rol}
        cargoActualIds={usuario.cargoAsignaciones.map((uc) => uc.cargo.id)}
        cargoEncargoIdsActuales={usuario.cargoAsignaciones.filter((uc) => uc.encargo).map((uc) => uc.cargo.id)}
        accesoActual={usuario.tramitesAcceso.map((a) => ({ tramiteTipoId: a.tramiteTipoId, nivel: a.nivel }))}
        seccionesActuales={usuario.seccionesAcceso.map((s) => s.seccion)}
        cargos={cargos.map((c) => ({ id: c.id, nombre: c.nombre }))}
        tramitesPorCategoria={tramitesPorCategoria}
        dependenciaActualId={usuario.dependenciaId}
        rolCorrespondenciaActual={usuario.rolCorrespondencia}
        rolCorrespondenciaVigenteHastaActual={usuario.rolCorrespondenciaVigenteHasta ? usuario.rolCorrespondenciaVigenteHasta.toISOString().slice(0, 10) : null}
        dependencias={dependencias.map((d) => ({ id: d.id, nombre: d.nombre }))}
        sexoActual={usuario.sexo}
        denominacionEmpleoActual={usuario.denominacionEmpleo}
        denominacionComplementoActual={usuario.denominacionComplemento}
        denominacionEncargoActual={usuario.denominacionEncargo}
        actoAdministrativoCargoActual={usuario.actoAdministrativoCargo}
        accesoFirmaActual={usuario.accesoFirma}
        politicaPassword={{ longitudMinima: config.passwordLongitudMinima, longitudMaxima: config.passwordLongitudMaxima }}
        vigenciaPassword={
          usuario.directorioActivo ? undefined : estadoVigenciaPassword(usuario.passwordCambiadaEn, config.passwordVigenciaDias)
        }
        estadoCuentaActual={usuario.estadoCuenta}
        rolesContratacionActuales={usuario.rolesContratacion}
        rolContratacionVigenteHastaActual={usuario.rolContratacionVigenteHasta ? usuario.rolContratacionVigenteHasta.toISOString().slice(0, 10) : null}
        modulosActuales={usuario.modulosAcceso}
        agendaVisitas={agenda ? <MiniPlaneador agenda={agenda} planificador={false} titulo="Visitas del funcionario" /> : undefined}
        visiblesGlobal={Object.fromEntries(MODULOS_USUARIO.map((m) => [m.id, config[m.campoGlobal]])) as Record<ModuloUsuario, boolean>}
      />


    </div>
  );
}
