import { accedeMemorandos, contextoMemorandos } from "@/lib/memorandos";
import { accedePanelNV } from "@/lib/negocios-verdes-permisos";
import { participaEnSolicitudes } from "@/lib/gecon-solicitud";
import Link from "next/link";
import { verificarSesion as getSession } from "@/lib/permisos";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { sincaConfigurado } from "@/lib/sinca";
import {
  enMenu,
  obtenerPermisosUsuario,
  puedeAccederSeccion,
  puedeAccederCorrespondencia,
  puedeAccederContratacion,
  puedeAdministrarCatalogoContratacion,
  puedeConvertirSolicitudVital,
  puedeCrearExpedienteContractual,
  puedeEditarFormatosVisita,
  puedeGestionarArchivo,
  puedePlanearVisitas,
  puedeRadicar,
  puedeVerTableroContratos,
  terminosAceptados,
  type ModuloMenu,
} from "@/lib/permisos";
import { Sidebar } from "@/components/Sidebar";
import { MobileNav } from "@/components/MobileNav";
import { AvisoTratamientoDatos } from "@/components/AvisoTratamientoDatos";
import { AsistenteAyuda } from "@/components/AsistenteAyuda";
import type { Capacidad, ModuloAyuda } from "@/lib/asistente/guias";
import { BarraSuperior } from "@/components/BarraSuperior";
import { MenuSuperiorSgdea } from "@/components/sgdea/MenuSuperiorSgdea";
import { db } from "@/lib/db";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}

async function subtituloSesion(session: NonNullable<Awaited<ReturnType<typeof getSession>>>) {
  const u = await db.usuario.findUnique({
    where: { id: session.userId },
    select: { denominacionEmpleo: true, denominacionComplemento: true, denominacionEncargo: true, sexo: true, rolesContratacion: true },
  });
  if (!u?.denominacionEmpleo && !u?.rolesContratacion.includes("CONTRATISTA") && session.rol === "ADMIN") return "Administrador";
  return u ? cargoDelFirmante(u) : "Funcionario";
}

export async function BarraSuperiorSesion() {
  const session = await getSession();
  if (!session) return null;
  return <BarraSuperior nombre={session.nombre} subtitulo={await subtituloSesion(session)} iniciales={iniciales(session.nombre)} />;
}

/** Menú horizontal del SGDEA (tema «Soft»); el componente decide si se ve. */
export async function MenuSuperiorSgdeaSesion() {
  const session = await getSession();
  if (!session) return null;
  const config = await getConfiguracionSitio();
  return <MenuSuperiorSgdea logoUrl={config.logoUrl} />;
}

export async function NavBar() {
  const session = await getSession();
  if (!session) return null;

  const [config, permisos, aceptoTerminos] = await Promise.all([
    getConfiguracionSitio(),
    obtenerPermisosUsuario(session.userId),
    terminosAceptados(session.userId),
  ]);
  const esAdmin = session.rol === "ADMIN";
  // Un módulo no disponible en Administración → Módulos no sale en el menú de nadie, tampoco del
  // administrador (como estaba antes del PR #102); el administrador puede entrar por la dirección.
  const visible = (m: ModuloMenu) => enMenu(permisos, m);
  const mostrarTramites = permisos.modulos.has("TRAMITES") && visible("TRAMITES");
  const mostrarVital = visible("VITAL") && (puedeAccederSeccion(permisos, "VITAL_BASE") || puedeAccederSeccion(permisos, "VITAL_DASHBOARD"));
  const mostrarSinca =
    sincaConfigurado() &&
    visible("SINCA") &&
    (puedeAccederSeccion(permisos, "SINCA_BASE") ||
      puedeAccederSeccion(permisos, "SINCA_DASHBOARD") ||
      puedeAccederSeccion(permisos, "SINCA_MINERIA"));
  const mostrarCorrespondencia = puedeAccederCorrespondencia(permisos) && visible("SGDEA");
  const mostrarContratacion = puedeAccederContratacion(permisos) && visible("GECON");
  const mostrarMemorandos = accedeMemorandos(permisos, config.memorandosVisibleFuncionarios !== false) && visible("MEMORANDOS");
  const mostrarNegociosVerdes = accedePanelNV(permisos) && visible("NEGOCIOS_VERDES");
  const subtitulo = await subtituloSesion(session);
  // El asistente de ayuda solo muestra pasos y enlaces de los módulos que la persona tiene en su menú.
  const modulosAyuda: ModuloAyuda[] = [
    ...(mostrarTramites ? (["TRAMITES"] as const) : []),
    ...(mostrarVital ? (["VITAL"] as const) : []),
    ...(mostrarSinca ? (["SINCA"] as const) : []),
    ...(mostrarCorrespondencia ? (["SGDEA"] as const) : []),
    ...(mostrarContratacion ? (["GECON"] as const) : []),
    ...(mostrarMemorandos ? (["MEMORANDOS"] as const) : []),
    ...(mostrarNegociosVerdes ? (["NEGOCIOS_VERDES"] as const) : []),
    ...(esAdmin ? (["ADMIN"] as const) : []),
  ];
  // Acciones de su rol: sin ellas, el asistente no le muestra los pasos de esas guías.
  const firmaMemorandos = mostrarMemorandos && (await contextoMemorandos(session.userId, permisos)).firmante;
  const capacidadesAyuda: Capacidad[] = (
    [
      ["TRAMITES_PLANEAR", mostrarTramites && puedePlanearVisitas(permisos)],
      ["TRAMITES_FORMATOS_VISITA", mostrarTramites && puedeEditarFormatosVisita(permisos)],
      ["VITAL_CONVERTIR", mostrarVital && puedeConvertirSolicitudVital(permisos)],
      ["SGDEA_RADICAR", mostrarCorrespondencia && puedeRadicar(permisos)],
      ["SGDEA_ARCHIVO", mostrarCorrespondencia && puedeGestionarArchivo(permisos)],
      ["MEMORANDOS_ENVIAR", firmaMemorandos],
      ["GECON_CREAR", mostrarContratacion && puedeCrearExpedienteContractual(permisos)],
      ["GECON_TABLERO", mostrarContratacion && puedeVerTableroContratos(permisos)],
      ["GECON_CATALOGO", mostrarContratacion && puedeAdministrarCatalogoContratacion(permisos)],
      ["GECON_SOLICITUDES", mostrarContratacion && participaEnSolicitudes(permisos)],
    ] as [Capacidad, boolean][]
  )
    .filter(([, si]) => si)
    .map(([c]) => c);

  const marca = (
    <Link prefetch={false} href="/" className="flex min-w-0 items-center gap-2.5 font-semibold text-white">
      {config.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={config.logoUrl} alt="CDMB" className="h-8 w-auto flex-none rounded bg-white p-0.5" />
      ) : (
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded bg-white text-sm font-bold text-cdmb-700">
          C
        </span>
      )}
      <span className="truncate">SIC CDMB</span>
    </Link>
  );

  return (
    <>
      <AvisoTratamientoDatos abierto={!aceptoTerminos} />
      <AsistenteAyuda modulos={modulosAyuda} capacidades={capacidadesAyuda} />

      <Sidebar
        logoUrl={config.logoUrl}
        esAdmin={esAdmin}
        mostrarTramites={mostrarTramites}
        mostrarVital={mostrarVital}
        mostrarSinca={mostrarSinca}
        mostrarCorrespondencia={mostrarCorrespondencia}
        mostrarContratacion={mostrarContratacion}
        mostrarMemorandos={mostrarMemorandos}
        mostrarNegociosVerdes={mostrarNegociosVerdes}
      />

      <header className="border-b-2 border-lateral-acento/80 bg-lateral-oscuro lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          {marca}
          <MobileNav
            esAdmin={esAdmin}
            mostrarTramites={mostrarTramites}
            mostrarVital={mostrarVital}
            mostrarSinca={mostrarSinca}
            mostrarCorrespondencia={mostrarCorrespondencia}
            mostrarContratacion={mostrarContratacion}
            mostrarMemorandos={mostrarMemorandos}
            mostrarNegociosVerdes={mostrarNegociosVerdes}
            logoUrl={config.logoUrl}
            nombre={session.nombre}
            subtitulo={subtitulo}
            iniciales={iniciales(session.nombre)}
          />
        </div>
      </header>
    </>
  );
}
