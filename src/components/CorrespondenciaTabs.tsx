"use client";

import { Inbox, Settings2, FolderOpen, FileText, LayoutDashboard, PenLine, Contact, Archive, ArchiveRestore, Landmark, Stamp, Library } from "lucide-react";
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
  "bitacora", "copias-seguridad", "almacenamiento", "reconocimiento-texto", "indicadores-servicio", "captura-correo", "digitalizacion", "escaneres", "cuentas-correo", "ubicaciones", "archivo-fisico", "ayuda", "flujos-a-cargo", "calendario-laboral", "fondo", "buzon", "mis-firmas", "rechazos", "matriz-moreq", "manual-demostracion", "terceros",
  "usuarios", "auditoria", "seguridad",
];
const esRutaBandeja = (p: string) =>
  p === "/correspondencia" ||
  (p.startsWith("/correspondencia/") && !NO_BANDEJA.some((s) => p.startsWith(`/correspondencia/${s}`)));

const SOLO_ADMIN = "Solo administrador";

/**
 * Las opciones de cada grupo se muestran en orden alfabético para encontrarlas
 * rápido en los grupos largos. El orden de los grupos no cambia. Al ordenar se
 * quitan los separadores, porque dejarían de separar bloques con sentido.
 */
export function ordenarOpcionesAlfabeticamente(grupos: GrupoMenu[]): GrupoMenu[] {
  const comparar = new Intl.Collator("es", { sensitivity: "base", numeric: true }).compare;
  return grupos.map((g) =>
    g.items
      ? { ...g, items: [...g.items].sort((a, b) => comparar(a.label, b.label)).map((it) => ({ ...it, separador: undefined })) }
      : g,
  );
}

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
    { label: "Panel de control", icon: LayoutDashboard, href: "/correspondencia/panel", coincide: /^\/correspondencia\/panel/ },
    permitido.radicar || permitido.distribuir
      ? {
          label: "Ventanilla única",
          icon: Stamp,
          items: [
            ...(permitido.radicar
              ? [
                  { href: "/correspondencia/nueva", label: "Radicación de entrada" },
                  { href: "/correspondencia/nueva/enviada", label: "Radicación de salida" },
                  { href: "/correspondencia/captura-correo", label: "Radicación por correo" },
                  { href: "/correspondencia/digitalizacion", label: "Bandeja de digitalización", prefijo: true },
                ]
              : []),
            { href: "/correspondencia?pqrsd=si", label: "PQRSD recibidas", separador: permitido.radicar },
            ...(permitido.distribuir ? [{ href: "/correspondencia?tipo=RECIBIDA&estado=EN_REPARTO", label: "Reparto y distribución" }] : []),
            ...(permitido.radicar ? [{ href: "/correspondencia?tipo=ENVIADA&despacho=sin_despachar", label: "Pendientes de despacho" }] : []),
          ],
        }
      : null,
    {
      label: "Correspondencia",
      icon: Inbox,
      insignia: insigniaFlujos,
      items: [
        { href: "/correspondencia", label: "Bandeja de radicados" },
        { href: "/correspondencia?asignadas=mi", label: "Asignados a mí" },
        { href: "/correspondencia?vencimiento=vencidas", label: "Términos vencidos" },
        { href: "/correspondencia/flujos-a-cargo", label: "Mis tareas de flujo", insignia: insigniaFlujos },
      ],
    },
    {
      label: "Firma electrónica",
      icon: PenLine,
      items: [
        { href: "/correspondencia/buzon", label: "Documentos por firmar", insignia: insigniaFirmas },
        { href: "/correspondencia/mis-firmas", label: "Documentos firmados" },
        { href: "/correspondencia/rechazos", label: "Firmas rechazadas" },
      ],
      insignia: insigniaFirmas,
    },
    permitido.expedientes
      ? {
          label: "Archivo de gestión",
          icon: FolderOpen,
          items: [
            { href: "/correspondencia/expedientes", label: "Expedientes", prefijo: true },
            { href: "/correspondencia/expedientes/nuevo", label: "Crear expediente" },
          ],
        }
      : null,
    permitido.expedientes
      ? {
          label: "Archivo central",
          icon: ArchiveRestore,
          items: [
            paraAdmin(permitido, { href: "/correspondencia/disposicion#transferencias", label: "Transferencias" }),
            paraAdmin(permitido, { href: "/correspondencia/disposicion#disposicion-final", label: "Disposición final" }),
            paraAdmin(permitido, { href: "/correspondencia/disposicion#actas", label: "Actas de eliminación" }),
          ],
        }
      : null,
    permitido.fondoHistorico
      ? { label: "Archivo histórico", icon: Landmark, href: "/correspondencia/fondo", coincide: /^\/correspondencia\/fondo/ }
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
      label: "TRD y metadatos",
      icon: Library,
      items: [
        paraAdmin(permitido, { href: "/correspondencia/admin", label: "Tabla de retención (TRD)" }),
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
        paraAdmin(permitido, { href: "/correspondencia/escaneres", label: "Escáneres" }),
        paraAdmin(permitido, { href: "/correspondencia/bitacora", label: "Bitácora de auditoría", separador: true }),
        paraAdmin(permitido, { href: "/correspondencia/copias-seguridad", label: "Copias de seguridad" }),
        paraAdmin(permitido, { href: "/correspondencia/almacenamiento", label: "Almacenamiento" }),
        paraAdmin(permitido, { href: "/correspondencia/reconocimiento-texto", label: "Reconocimiento de texto (OCR)" }),
        paraAdmin(permitido, { href: "/correspondencia/datos-prueba", label: "Reiniciar datos de prueba" }),
        paraAdmin(permitido, { href: "/correspondencia/indicadores-servicio", label: "Indicadores de servicio" }),
        paraAdmin(permitido, { href: "/correspondencia/matriz-moreq", label: "Cumplimiento MoReq", separador: true }),
        paraAdmin(permitido, { href: "/pqrsd", label: "Formulario PQRSD público", externo: true }),
        ...(permitido.administradorSistema ? [{ href: "/correspondencia/manual-demostracion", label: "Manual de demostración" }] : []),
      ],
    },
  ];

  return (
    <BarraModulo
      grupos={ordenarOpcionesAlfabeticamente(grupos.filter((g): g is GrupoMenu => g !== null))}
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
