"use client";

import { textoPendientesFirma, type ResumenPendientesFirma } from "@/lib/calidad-firma";
import { LayoutDashboard, Briefcase, Inbox, UserSquare2, ShieldCheck, ClipboardList } from "lucide-react";
import { BarraModulo, type GrupoMenu, type ItemMenu } from "@/components/BarraModulo";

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

const entrada = (ok: boolean, leyenda: string, it: ItemMenu): ItemMenu => (ok ? it : { ...it, bloqueadoPara: leyenda });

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
  /** Tesorería: cuentas aprobadas sin pago en SECOP II (suman en la insignia del Panel). */
  cuentasPorPagar?: number;
}) {
  const pendientesPanel = pendientesFirma.listos + informesPorRadicar;
  const insigniaPanel = {
    valor: pendientesPanel + pasosFlujo.total + sinEnlaceSecop + cuentasPorPagar,
    alerta: pendientesPanel > 0 || pasosFlujo.vencidos > 0 || sinEnlaceSecop > 0,
    titulo: [
      pendientesFirma.total > 0 ? textoPendientesFirma(pendientesFirma) : "",
      informesPorRadicar > 0 ? `${informesPorRadicar} informe(s) de supervisión por radicar` : "",
      pasosFlujo.total > 0 ? `${pasosFlujo.total} paso(s) de flujo a su cargo${pasosFlujo.vencidos > 0 ? `, ${pasosFlujo.vencidos} vencido(s)` : ""}` : "",
      sinEnlaceSecop > 0 ? `${sinEnlaceSecop} contrato(s) sin enlace con SECOP II` : "",
      cuentasPorPagar > 0 ? `${cuentasPorPagar} cuenta(s) aprobada(s) por pagar` : "",
    ]
      .filter(Boolean)
      .join("; "),
  };
  const insigniaFirmas = {
    valor: pendientesFirma.total,
    alerta: pendientesFirma.listos > 0,
    titulo: textoPendientesFirma(pendientesFirma),
  };
  const grupos: GrupoMenu[] = [
    {
      label: "Panel",
      icon: LayoutDashboard,
      insignia: insigniaPanel,
      items: [
        {
          href: "/contratacion/panel",
          label: "Pendientes",
          insignia: insigniaPanel,
        },
        { href: "/contratacion/panel/expedientes", label: "Expedientes por etapa" },
        { href: "/contratacion/panel/indicadores", label: "Indicadores" },
        ...(permitido.seguimientoCdCps ? [{ href: "/contratacion/panel/seguimiento", label: "Seguimiento CD-CPS" }] : []),
        ...(permitido.cuentasPorPagar
          ? [
              {
                href: "/contratacion/panel/cuentas-por-pagar",
                label: "Cuentas por pagar",
                ...(cuentasPorPagar > 0 ? { insignia: { valor: cuentasPorPagar, alerta: false, titulo: `${cuentasPorPagar} cuenta(s) aprobada(s) por pagar` } } : {}),
              },
            ]
          : []),
        ...(permitido.tableroContratos ? [{ href: "/contratacion/panel/contratos", label: "Contratos y recursos" }] : []),
        ...(permitido.gestion ? [{ href: "/contratacion/panel/sistema", label: "Sistema", separador: true }] : []),
      ],
    },
    {
      label: "Expedientes",
      icon: Briefcase,
      items: [
        { href: "/contratacion/expedientes", label: "Expedientes contractuales" },
        entrada(permitido.crearExpediente, "Solo administrador, jefe o personal de contratación", { href: "/contratacion/expedientes/nuevo", label: "Nuevo expediente" }),
        { href: "/contratacion/archivo", label: "Archivo (contratos cerrados)", separador: true },
      ],
    },
    ...(permitido.prestacionServicios
      ? [
          {
            label: "Prestación de servicios",
            icon: ClipboardList,
            insignia: { valor: solicitudesPendientes, alerta: solicitudesPendientes > 0, titulo: `${solicitudesPendientes} solicitud(es) de prestación de servicios esperan su acción` },
            items: [
              {
                href: "/contratacion/prestacion-servicios",
                label: "Solicitudes",
                insignia: { valor: solicitudesPendientes, alerta: solicitudesPendientes > 0, titulo: `${solicitudesPendientes} esperan su acción` },
              },
              ...(permitido.crearSolicitud ? [{ href: "/contratacion/prestacion-servicios/nueva", label: "Nueva solicitud" }] : []),
            ],
          } satisfies GrupoMenu,
        ]
      : []),
    permitido.verContratistas
      ? { label: "Contratistas", icon: UserSquare2, href: "/contratacion/contratistas" }
      : { label: "Contratistas", icon: UserSquare2, href: "/contratacion/contratistas", bloqueadoPara: ADMIN_O_JEFE },
    {
      label: "Firmas",
      icon: Inbox,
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
    {
      label: "Administración",
      icon: ShieldCheck,
      lado: "derecha",
      items: [
        entrada(permitido.catalogo, ADMIN_O_JEFE, { href: "/contratacion/catalogo", label: "Catálogo de requisitos", prefijo: true }),
        entrada(permitido.soloAdministrador, SOLO_ADMIN, { href: "/contratacion/disposicion", label: "Disposición final (TRD)", prefijo: true }),
        entrada(permitido.administradorSistema, SOLO_ADMIN, { href: "/contratacion/clasificacion-trd", label: "Clasificación TRD", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/cuantias", label: "Topes de cuantía por vigencia", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/dependencias-aprobacion", label: "Dependencias que aprueban", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/flujos", label: "Flujos de trabajo", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/bitacora", label: "Bitácora del GECON", prefijo: true, separador: true }),
        entrada(permitido.administradorSistema, SOLO_ADMIN, { href: "/usuarios", label: "Usuarios y roles", prefijo: true, externo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/auditoria", label: "Auditoría de cuentas", prefijo: true }),
        entrada(permitido.gestion, ADMIN_O_JEFE, { href: "/contratacion/seguridad", label: "Seguridad (contraseñas, accesos)", prefijo: true }),
        ...(permitido.administradorSistema ? [{ href: "/contratacion/manual-demostracion", label: "Manual de demostración", prefijo: true, separador: true }] : []),
      ],
    },
  ];

  return <BarraModulo grupos={grupos} ariaLabel="Secciones de GECON" />;
}
