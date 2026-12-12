"use client";

import { Inbox, Settings2, FolderOpen, FileText, LayoutDashboard, PenLine, Contact, Archive, Stamp, Library } from "lucide-react";
import { BarraModulo, type GrupoMenu, type ItemMenu } from "@/components/BarraModulo";
import { textoPendientesFirma, type ResumenPendientesFirma } from "@/lib/calidad-firma";

type Permitido = {
  bandeja: boolean;
  expedientes: boolean;
  radicar: boolean;
  distribuir: boolean;
  admin: boolean;
  administradorSistema: boolean;
  fondoHistorico: boolean;
  archivo?: boolean;
};

const NO_BANDEJA = [
  "nueva", "admin", "panel", "plantillas", "disposicion", "expedientes", "reportes",
  "bitacora", "copias-seguridad", "indicadores-servicio", "captura-correo", "cuentas-correo", "ubicaciones", "archivo-fisico", "ayuda", "flujos-a-cargo", "calendario-laboral", "fondo", "buzon", "mis-firmas", "rechazos", "matriz-moreq", "manual-demostracion", "terceros",
  "usuarios", "auditoria", "seguridad",
];
const esRutaBandeja = (p: string) =>
  p === "/correspondencia" ||
  (p.startsWith("/correspondencia/") && !NO_BANDEJA.some((s) => p.startsWith(`/correspondencia/${s}`)));

const SOLO_ADMIN = "Solo administrador";

const paraAdmin = (permitido: Permitido, it: ItemMenu): ItemMenu => (permitido.admin ? it : { ...it, bloqueadoPara: SOLO_ADMIN });

export function CorrespondenciaTabs({
  permitido,
  pendientesFirma,
  pasosFlujo = 0,
}: {
  permitido: Permitido;
  pendientesFirma: ResumenPendientesFirma;
  pasosFlujo?: number;
}) {
  const insigniaFlujos = { valor: pasosFlujo, alerta: pasosFlujo > 0, titulo: `${pasosFlujo} paso(s) de flujo de trabajo a su cargo` };
  const insigniaFirmas = {
    valor: pendientesFirma.total,
    alerta: pendientesFirma.listos > 0,
    titulo: textoPendientesFirma(pendientesFirma),
  };
  const grupos: (GrupoMenu | null)[] = [
    {
      label: "Panel de control",
      icon: LayoutDashboard,
      items: [
        { href: "/correspondencia/panel", label: "Mis pendientes" },
        { href: "/correspondencia/panel/correspondencia", label: "Indicadores de correspondencia" },
        { href: "/correspondencia/panel/archivo", label: "Indicadores de archivo" },
        ...(permitido.admin ? [{ href: "/correspondencia/panel/sistema", label: "Estado del sistema", separador: true }] : []),
      ],
    },
    permitido.radicar || permitido.distribuir
      ? {
          label: "Ventanilla única",
          icon: Stamp,
          items: [
            ...(permitido.radicar
              ? [
                  { href: "/correspondencia/nueva", label: "Radicar comunicación recibida" },
                  { href: "/correspondencia/nueva/enviada", label: "Radicar comunicación enviada" },
                  { href: "/correspondencia/captura-correo", label: "Radicar desde correo electrónico" },
                ]
              : []),
            { href: "/correspondencia?pqrsd=si", label: "PQRSD recibidas", separador: permitido.radicar },
            ...(permitido.distribuir ? [{ href: "/correspondencia?tipo=RECIBIDA&estado=EN_REPARTO", label: "Distribución y reparto" }] : []),
            ...(permitido.radicar ? [{ href: "/correspondencia?tipo=ENVIADA&despacho=sin_despachar", label: "Envíos por despachar" }] : []),
            { href: "/pqrsd", label: "Formulario público de PQRSD", externo: true, separador: true },
          ],
        }
      : null,
    {
      label: "Gestión de comunicaciones",
      icon: Inbox,
      insignia: insigniaFlujos,
      items: [
        { href: "/correspondencia", label: "Bandeja de radicados" },
        { href: "/correspondencia?asignadas=mi", label: "Asignados a mí" },
        { href: "/correspondencia?vencimiento=vencidas", label: "Términos vencidos" },
        { href: "/correspondencia/flujos-a-cargo", label: "Tareas de flujo a mi cargo", insignia: insigniaFlujos },
      ],
    },
    {
      label: "Firmas",
      icon: PenLine,
      items: [
        { href: "/correspondencia/buzon", label: "Documentos por firmar", insignia: insigniaFirmas },
        { href: "/correspondencia/mis-firmas", label: "Documentos firmados" },
        { href: "/correspondencia/rechazos", label: "Firmas rechazadas" },
      ],
      insignia: insigniaFirmas,
    },
    permitido.expedientes || permitido.fondoHistorico
      ? {
          label: "Expedientes",
          icon: FolderOpen,
          items: [
            ...(permitido.expedientes
              ? [
                  { href: "/correspondencia/expedientes", label: "Expedientes electrónicos", prefijo: true },
                  { href: "/correspondencia/expedientes/nuevo", label: "Crear expediente" },
                  paraAdmin(permitido, { href: "/correspondencia/disposicion", label: "Transferencias y disposición final", prefijo: true, separador: true }),
                ]
              : []),
            ...(permitido.fondoHistorico
              ? [{ href: "/correspondencia/fondo", label: "Fondo documental histórico", prefijo: true, separador: !permitido.admin && permitido.expedientes }]
              : []),
          ],
        }
      : null,
    {
      label: "Archivo físico",
      icon: Archive,
      items: [
        { href: "/correspondencia/archivo-fisico", label: "Armario y cajas" },
        { href: "/correspondencia/archivo-fisico/expedientes", label: "Expedientes físicos" },
        ...(permitido.archivo ? [{ href: "/correspondencia/archivo-fisico/expedientes/nuevo", label: "Crear expediente físico" }] : []),
        ...(permitido.admin ? [{ href: "/correspondencia/ubicaciones", label: "Estructura del archivo", separador: true }] : []),
      ],
    },
    {
      label: "Instrumentos archivísticos",
      icon: Library,
      items: [
        paraAdmin(permitido, { href: "/correspondencia/admin", label: "Tablas de retención (TRD)" }),
        paraAdmin(permitido, { href: "/correspondencia/admin/metadatos", label: "Esquema de metadatos", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/admin/vocabulario", label: "Vocabulario controlado", prefijo: true }),
      ],
    },
    { label: "Terceros", icon: Contact, href: "/correspondencia/terceros", coincide: /^\/correspondencia\/terceros/ },
    { label: "Plantillas", icon: FileText, href: "/correspondencia/plantillas" },
    {
      label: "Administración",
      icon: Settings2,
      lado: "derecha",
      items: [
        paraAdmin(permitido, { href: "/correspondencia/usuarios", label: "Usuarios y roles", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/seguridad", label: "Políticas de seguridad", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/auditoria", label: "Auditoría de cuentas", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/admin/flujos", label: "Flujos de trabajo", prefijo: true, separador: true }),
        paraAdmin(permitido, { href: "/admin/calendario-laboral", label: "Calendario laboral", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/cuentas-correo", label: "Cuentas de correo", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/bitacora", label: "Bitácora de auditoría", separador: true }),
        paraAdmin(permitido, { href: "/correspondencia/copias-seguridad", label: "Copias de seguridad" }),
        paraAdmin(permitido, { href: "/correspondencia/indicadores-servicio", label: "Indicadores de servicio" }),
        { href: "/correspondencia/matriz-moreq", label: "Matriz de cumplimiento MoReq", separador: true },
        ...(permitido.administradorSistema ? [{ href: "/correspondencia/manual-demostracion", label: "Manual de demostración" }] : []),
      ],
    },
  ];

  return (
    <BarraModulo
      grupos={grupos.filter((g): g is GrupoMenu => g !== null)}
      ariaLabel="Secciones del SGDEA"
      esItemActivo={(it, pathname) => {
        const ruta = it.href.split("?")[0]!;
        if (ruta === "/correspondencia") return esRutaBandeja(pathname);
        if (ruta === "/correspondencia/archivo-fisico") return pathname === ruta || pathname.startsWith(`${ruta}/lugar`);
        return it.prefijo ? pathname === ruta || pathname.startsWith(ruta + "/") : pathname === ruta;
      }}
    />
  );
}
