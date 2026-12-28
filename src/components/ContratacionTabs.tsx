"use client";

import { textoPendientesFirma, type ResumenPendientesFirma } from "@/lib/calidad-firma";
import { LayoutDashboard, Briefcase, Inbox, UserSquare2, ShieldCheck, ClipboardList, Archive, Library, SlidersHorizontal, FilePlus2, Workflow, Banknote } from "lucide-react";
import { BarraModulo, type GrupoMenu, type ItemMenu, type SeccionMenu } from "@/components/BarraModulo";

export type PermitidoContratacion = {
  administrar: boolean;
  crearExpediente: boolean;
  catalogo: boolean;
  verContratistas: boolean;
  soloAdministrador: boolean;
  gestion: boolean;
  tableroContratos: boolean;
  administradorSistema: boolean;
  /** Participa en las solicitudes de prestación de servicios (Unidad Gestora, jefe, Talento Humano, Banco de Proyectos o Servidor designado). */
  prestacionServicios?: boolean;
  crearSolicitud?: boolean;
  /** Paso 4: pestaña «Seguimiento CD-CPS» (gestión, supervisión de la dependencia o personal de contratación). */
  seguimientoCdCps?: boolean;
  /** Tesorería (9-dic-2026): bandeja «Cuentas por pagar» del pago mensual. */
  cuentasPorPagar?: boolean;
};

const SOLO_ADMIN = "Solo administrador";
const ADMIN_O_JEFE = "Solo administrador o jefe de contratación";

// Prestación de servicios va de primera y con sus opciones a la vista: es lo que más se hace en GECON
// (pedido del usuario, 28-dic-2026). Archivo y Configuración se llaman igual que en el SGDEA.
const PRESTACION: SeccionMenu = { titulo: "Prestación de servicios" };
const GESTION: SeccionMenu = { titulo: "Gestión contractual" };
const ARCHIVO: SeccionMenu = { titulo: "Archivo" };
const CONFIGURACION: SeccionMenu = { titulo: "Configuración", plegada: true };

/** Panel y sus pestañas (PestanasPanelGecon); «Seguimiento CD-CPS» y «Cuentas por pagar» van en Prestación de servicios. */
const RUTA_PANEL = /^\/contratacion\/panel(\/(expedientes|indicadores|contratos|sistema))?$/;

/** El listado de solicitudes y la ficha de cada una, no «Nueva solicitud». */
export const RUTA_SOLICITUDES = /^\/contratacion\/prestacion-servicios(\/(?!nueva$)[^/]+)?$/;

const entrada = (ok: boolean, leyenda: string, it: ItemMenu): ItemMenu => (ok ? it : { ...it, bloqueadoPara: leyenda });

/** La ficha de un expediente marca su listado en el menú. */
export function itemActivoGecon(it: ItemMenu, pathname: string): boolean {
  if (it.href === "/contratacion/expedientes")
    return pathname === it.href || (pathname.startsWith(`${it.href}/`) && !pathname.endsWith("/nuevo"));
  return pathname === it.href || (Boolean(it.prefijo) && pathname.startsWith(`${it.href}/`));
}

export function ContratacionTabs({
  permitido,
  pendientesFirma,
  rechazosFirma = 0,
  informesPorRadicar = 0,
  solicitudesPendientes = 0,
  pasosFlujo = { total: 0, vencidos: 0 },
  sinEnlaceSecop = 0,
  cuentasPorPagar = 0,
}: {
  permitido: PermitidoContratacion;
  pendientesFirma: ResumenPendientesFirma;
  rechazosFirma?: number;
  informesPorRadicar?: number;
  solicitudesPendientes?: number;
  /** Pasos de flujo de GECON a cargo de la persona; la insignia se pone roja si alguno está vencido. */
  pasosFlujo?: { total: number; vencidos: number };
  /** Contratos aceptados en SECOP II que GECON aún no tiene enlazados (alerta permanente). */
  sinEnlaceSecop?: number;
  /** Tesorería: cuentas aprobadas sin pago en SECOP II (insignia de «Cuentas por pagar»). */
  cuentasPorPagar?: number;
}) {
  const pendientesPanel = pendientesFirma.listos + informesPorRadicar;
  const insigniaPanel = {
    valor: pendientesPanel + pasosFlujo.total + sinEnlaceSecop,
    alerta: pendientesPanel > 0 || pasosFlujo.vencidos > 0 || sinEnlaceSecop > 0,
    texto: "por hacer",
    titulo: [
      pendientesFirma.total > 0 ? textoPendientesFirma(pendientesFirma) : "",
      informesPorRadicar > 0 ? `${informesPorRadicar} informe(s) de supervisión por radicar` : "",
      pasosFlujo.total > 0 ? `${pasosFlujo.total} paso(s) de flujo a su cargo${pasosFlujo.vencidos > 0 ? `, ${pasosFlujo.vencidos} vencido(s)` : ""}` : "",
      sinEnlaceSecop > 0 ? `${sinEnlaceSecop} contrato(s) sin enlace con SECOP II` : "",
    ]
      .filter(Boolean)
      .join("; "),
  };
  const insigniaFirmas = {
    valor: pendientesFirma.total,
    alerta: pendientesFirma.listos > 0,
    titulo: textoPendientesFirma(pendientesFirma),
  };
  const insigniaSolicitudes = { valor: solicitudesPendientes, alerta: solicitudesPendientes > 0, titulo: `${solicitudesPendientes} solicitud(es) de prestación de servicios esperan su acción` };
  const insigniaCuentas = { valor: cuentasPorPagar, alerta: false, titulo: `${cuentasPorPagar} cuenta(s) aprobada(s) por pagar` };
  const prestacion: GrupoMenu[] = [
    ...(permitido.prestacionServicios
      ? [{ label: "Solicitudes", icon: ClipboardList, seccion: PRESTACION, href: "/contratacion/prestacion-servicios", coincide: RUTA_SOLICITUDES, insignia: insigniaSolicitudes }]
      : []),
    ...(permitido.prestacionServicios && permitido.crearSolicitud
      ? [{ label: "Nueva solicitud", icon: FilePlus2, seccion: PRESTACION, href: "/contratacion/prestacion-servicios/nueva" }]
      : []),
    ...(permitido.seguimientoCdCps ? [{ label: "Seguimiento CD-CPS", icon: Workflow, seccion: PRESTACION, href: "/contratacion/panel/seguimiento" }] : []),
    ...(permitido.cuentasPorPagar ? [{ label: "Cuentas por pagar", icon: Banknote, seccion: PRESTACION, href: "/contratacion/panel/cuentas-por-pagar", insignia: insigniaCuentas }] : []),
  ];

  const grupos: GrupoMenu[] = [
    { label: "Panel", icon: LayoutDashboard, href: "/contratacion/panel", coincide: RUTA_PANEL, insignia: insigniaPanel },
    ...prestacion,
    {
      label: "Expedientes",
      icon: Briefcase,
      seccion: GESTION,
      items: [
        { href: "/contratacion/expedientes", label: "Expedientes contractuales" },
        entrada(permitido.crearExpediente, "Solo administrador, jefe o personal de contratación", { href: "/contratacion/expedientes/nuevo", label: "Nuevo expediente" }),
      ],
    },
    {
      label: "Contratistas",
      icon: UserSquare2,
      seccion: GESTION,
      href: "/contratacion/contratistas",
      ...(permitido.verContratistas ? {} : { bloqueadoPara: ADMIN_O_JEFE }),
    },
    {
      label: "Firmas",
      icon: Inbox,
      seccion: GESTION,
      items: [
        { href: "/contratacion/buzon", label: "Buzón de firmas", insignia: insigniaFirmas },
        { href: "/contratacion/mis-firmas", label: "Mis firmas" },
        {
          href: "/contratacion/rechazos-firma",
          label: "Rechazos al firmar",
          insignia: { valor: rechazosFirma, alerta: rechazosFirma > 0, titulo: `${rechazosFirma} firma(s) rechazada(s) de documentos que usted cargó` },
        },
      ],
      insignia: { ...insigniaFirmas, valor: insigniaFirmas.valor + rechazosFirma, alerta: insigniaFirmas.alerta || rechazosFirma > 0 },
    },
    { label: "Contratos cerrados", icon: Archive, seccion: ARCHIVO, href: "/contratacion/archivo" },
    {
      label: "Retención (TRD)",
      icon: Library,
      seccion: ARCHIVO,
      items: [
        entrada(permitido.administradorSistema, SOLO_ADMIN, { href: "/contratacion/clasificacion-trd", label: "Clasificación TRD", prefijo: true }),
        entrada(permitido.soloAdministrador, SOLO_ADMIN, { href: "/contratacion/disposicion", label: "Disposición final (TRD)", prefijo: true }),
      ],
    },
    {
      label: "Reglas del proceso",
      icon: SlidersHorizontal,
      seccion: CONFIGURACION,
      items: [
        entrada(permitido.catalogo, ADMIN_O_JEFE, { href: "/contratacion/catalogo", label: "Catálogo de requisitos", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/cuantias", label: "Topes de cuantía", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/dependencias-aprobacion", label: "Dependencias que aprueban", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/flujos", label: "Flujos de trabajo", prefijo: true }),
      ],
    },
    {
      label: "Administración",
      icon: ShieldCheck,
      seccion: CONFIGURACION,
      lado: "derecha",
      items: [
        entrada(permitido.administradorSistema, SOLO_ADMIN, { href: "/usuarios", label: "Usuarios y roles", prefijo: true, externo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/seguridad", label: "Seguridad", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/auditoria", label: "Auditoría de cuentas", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/bitacora", label: "Bitácora del GECON", prefijo: true }),
        ...(permitido.administradorSistema ? [{ href: "/contratacion/manual-demostracion", label: "Manual de demostración", prefijo: true, separador: true }] : []),
      ],
    },
  ];

  return <BarraModulo grupos={grupos} ariaLabel="Secciones de GECON" esItemActivo={itemActivoGecon} />;
}
