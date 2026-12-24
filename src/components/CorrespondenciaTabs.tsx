"use client";

import { Inbox, Settings2, FolderOpen, FileText, LayoutDashboard, PenLine, Contact, Archive, ArchiveRestore, Landmark, Stamp, Library } from "lucide-react";
import { BarraModulo, type GrupoMenu, type ItemMenu, type SeccionMenu } from "@/components/BarraModulo";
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
  "bitacora", "copias-seguridad", "almacenamiento", "reconocimiento-texto", "formatos-preservacion", "interoperabilidad", "complementos", "exportacion", "indicadores-servicio", "captura-correo", "digitalizacion", "escaneres", "cuentas-correo", "pqrsd-portal", "ubicaciones", "archivo-fisico", "ayuda", "flujos-a-cargo", "calendario-laboral", "fondo", "buzon", "mis-firmas", "rechazos", "matriz-moreq", "manual-demostracion", "terceros",
  "usuarios", "auditoria", "seguridad",
];
const esRutaBandeja = (p: string) =>
  p === "/correspondencia" ||
  (p.startsWith("/correspondencia/") && !NO_BANDEJA.some((s) => p.startsWith(`/correspondencia/${s}`)));

const SOLO_ADMIN = "Solo administrador";

/**
 * Orden de las opciones de cada grupo: primero las principales (marcadas con `principal`, en el orden en que
 * se declaran), luego las demás en orden alfabético. El orden de los grupos no cambia. En la barra superior
 * un separador divide las principales del resto; los separadores declarados se descartan.
 */
export function ordenarOpciones(grupos: GrupoMenu[]): GrupoMenu[] {
  const comparar = new Intl.Collator("es", { sensitivity: "base", numeric: true }).compare;
  return grupos.map((g) => {
    if (!g.items) return g;
    const principales = g.items.filter((it) => it.principal);
    const resto = g.items.filter((it) => !it.principal).sort((a, b) => comparar(a.label, b.label));
    return {
      ...g,
      items: [
        ...principales.map((it) => ({ ...it, separador: undefined })),
        ...resto.map((it, i) => ({ ...it, separador: i === 0 && principales.length > 0 ? true : undefined })),
      ],
    };
  });
}

const OPERACION: SeccionMenu = { titulo: "Operación" };
const ARCHIVO: SeccionMenu = { titulo: "Archivo" };
const CONFIGURACION: SeccionMenu = { titulo: "Configuración", plegada: true };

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
  // Nombres cortos: el menú lateral corta los grupos de más de unos 20 caracteres y las opciones de más de unos 25.
  const grupos: (GrupoMenu | null)[] = [
    { label: "Panel de control", icon: LayoutDashboard, seccion: OPERACION, href: "/correspondencia/panel", coincide: /^\/correspondencia\/panel/ },
    permitido.radicar || permitido.distribuir
      ? {
          label: "Ventanilla única",
          icon: Stamp,
          seccion: OPERACION,
          items: [
            ...(permitido.radicar
              ? [
                  { href: "/correspondencia/nueva", label: "Radicación de entrada", principal: true },
                  { href: "/correspondencia/nueva/enviada", label: "Radicación de salida", principal: true },
                  { href: "/correspondencia/captura-correo", label: "Radicación por correo", principal: true },
                  { href: "/correspondencia/digitalizacion", label: "Bandeja de digitalización", prefijo: true },
                ]
              : []),
            { href: "/correspondencia?pqrsd=si", label: "PQRSD recibidas" },
            ...(permitido.distribuir ? [{ href: "/correspondencia?tipo=RECIBIDA&estado=EN_REPARTO", label: "Reparto y distribución" }] : []),
            ...(permitido.radicar ? [{ href: "/correspondencia?tipo=ENVIADA&despacho=sin_despachar", label: "Pendientes de despacho" }] : []),
          ],
        }
      : null,
    {
      label: "Correspondencia",
      icon: Inbox,
      seccion: OPERACION,
      insignia: insigniaFlujos,
      items: [
        { href: "/correspondencia", label: "Bandeja de radicados", principal: true },
        { href: "/correspondencia?asignadas=mi", label: "Asignados a mí", principal: true },
        { href: "/correspondencia?vencimiento=vencidas", label: "Términos vencidos" },
        { href: "/correspondencia/flujos-a-cargo", label: "Mis tareas de flujo", insignia: insigniaFlujos },
      ],
    },
    {
      label: "Firma electrónica",
      icon: PenLine,
      seccion: OPERACION,
      items: [
        { href: "/correspondencia/buzon", label: "Documentos por firmar", principal: true, insignia: insigniaFirmas },
        { href: "/correspondencia/mis-firmas", label: "Documentos firmados" },
        { href: "/correspondencia/rechazos", label: "Firmas rechazadas" },
      ],
      insignia: insigniaFirmas,
    },
    permitido.expedientes
      ? {
          label: "Archivo de gestión",
          icon: FolderOpen,
          seccion: ARCHIVO,
          items: [
            { href: "/correspondencia/expedientes", label: "Expedientes", prefijo: true, principal: true },
            { href: "/correspondencia/expedientes/nuevo", label: "Crear expediente" },
          ],
        }
      : null,
    permitido.expedientes
      ? {
          label: "Archivo central",
          icon: ArchiveRestore,
          seccion: ARCHIVO,
          items: [
            paraAdmin(permitido, { href: "/correspondencia/disposicion#transferencias", label: "Transferencias", principal: true }),
            paraAdmin(permitido, { href: "/correspondencia/disposicion#disposicion-final", label: "Disposición final" }),
            paraAdmin(permitido, { href: "/correspondencia/disposicion#actas", label: "Actas de eliminación" }),
          ],
        }
      : null,
    permitido.fondoHistorico
      ? { label: "Archivo histórico", icon: Landmark, seccion: ARCHIVO, href: "/correspondencia/fondo", coincide: /^\/correspondencia\/fondo/ }
      : null,
    {
      label: "Archivo físico",
      icon: Archive,
      seccion: ARCHIVO,
      items: [
        { href: "/correspondencia/archivo-fisico", label: "Armario y cajas", principal: true },
        { href: "/correspondencia/archivo-fisico/expedientes", label: "Expedientes físicos" },
        ...(permitido.archivo ? [{ href: "/correspondencia/archivo-fisico/expedientes/nuevo", label: "Crear expediente físico" }] : []),
        ...(permitido.admin ? [{ href: "/correspondencia/ubicaciones", label: "Estructura del archivo" }] : []),
      ],
    },
    {
      label: "TRD y metadatos",
      icon: Library,
      seccion: CONFIGURACION,
      items: [
        paraAdmin(permitido, { href: "/correspondencia/admin", label: "Tabla de retención (TRD)", principal: true }),
        paraAdmin(permitido, { href: "/correspondencia/admin/metadatos", label: "Esquema de metadatos", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/admin/vocabulario", label: "Vocabulario controlado", prefijo: true }),
      ],
    },
    { label: "Terceros", icon: Contact, seccion: CONFIGURACION, href: "/correspondencia/terceros", coincide: /^\/correspondencia\/terceros/ },
    { label: "Plantillas", icon: FileText, seccion: CONFIGURACION, href: "/correspondencia/plantillas" },
    {
      label: "Administración",
      icon: Settings2,
      seccion: CONFIGURACION,
      lado: "derecha",
      items: [
        paraAdmin(permitido, { href: "/correspondencia/usuarios", label: "Usuarios y roles", prefijo: true, principal: true }),
        paraAdmin(permitido, { href: "/correspondencia/seguridad", label: "Políticas de seguridad", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/auditoria", label: "Auditoría de cuentas", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/admin/flujos", label: "Flujos de trabajo", prefijo: true }),
        paraAdmin(permitido, { href: "/admin/calendario-laboral", label: "Calendario laboral", prefijo: true, externo: true }),
        paraAdmin(permitido, { href: "/correspondencia/cuentas-correo", label: "Cuentas de correo", prefijo: true }),
        paraAdmin(permitido, { href: "/correspondencia/pqrsd-portal", label: "PQRSD del portal web" }),
        paraAdmin(permitido, { href: "/correspondencia/escaneres", label: "Escáneres" }),
        paraAdmin(permitido, { href: "/correspondencia/bitacora", label: "Bitácora de auditoría" }),
        paraAdmin(permitido, { href: "/correspondencia/copias-seguridad", label: "Copias de seguridad" }),
        paraAdmin(permitido, { href: "/correspondencia/almacenamiento", label: "Almacenamiento" }),
        paraAdmin(permitido, { href: "/correspondencia/reconocimiento-texto", label: "Reconocimiento de texto (OCR)" }),
        paraAdmin(permitido, { href: "/correspondencia/formatos-preservacion", label: "Formatos de preservación" }),
        paraAdmin(permitido, { href: "/correspondencia/complementos", label: "Complementos" }),
        paraAdmin(permitido, { href: "/correspondencia/interoperabilidad", label: "Interoperabilidad" }),
        paraAdmin(permitido, { href: "/correspondencia/exportacion", label: "Exportación y migración" }),
        paraAdmin(permitido, { href: "/correspondencia/datos-prueba", label: "Reiniciar datos de prueba" }),
        paraAdmin(permitido, { href: "/correspondencia/indicadores-servicio", label: "Indicadores de servicio" }),
        paraAdmin(permitido, { href: "/correspondencia/matriz-moreq", label: "Cumplimiento MoReq" }),
        paraAdmin(permitido, { href: "/pqrsd", label: "Formulario PQRSD público", externo: true }),
        ...(permitido.administradorSistema ? [{ href: "/correspondencia/manual-demostracion", label: "Manual de demostración" }] : []),
      ],
    },
  ];

  return (
    <BarraModulo
      grupos={ordenarOpciones(grupos.filter((g): g is GrupoMenu => g !== null))}
      ariaLabel="Secciones del SGDEA"
      esItemActivo={(it, pathname) => {
        const ruta = it.href.split(/[?#]/)[0]!;
        // Las tres opciones de Archivo central abren secciones de la misma pantalla: solo la primera se marca activa.
        if (it.href.includes("#")) return it.href.endsWith("#transferencias") && pathname === ruta;
        if (ruta === "/correspondencia") return esRutaBandeja(pathname);
        if (ruta === "/correspondencia/archivo-fisico") return pathname === ruta || pathname.startsWith(`${ruta}/lugar`);
        return it.prefijo ? pathname === ruta || pathname.startsWith(ruta + "/") : pathname === ruta;
      }}
    />
  );
}
