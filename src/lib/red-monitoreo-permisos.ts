import type { Capacidad } from "@/lib/asistente/guias";
import { tienePermiso, type PermisosUsuario } from "@/lib/permisos";

export function accedeRedMonitoreo(p: PermisosUsuario): boolean {
  return p.esAdmin || (p.modulos.has("RED_MONITOREO") && tienePermiso(p, "redMonitoreo.consulta", "LEER"));
}

export function puedeDescargarRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.consulta", "CREAR"));
}

export function puedeMineriaRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.mineria", "LEER"));
}

/** «Mis informes». No depende de la consulta pública: siempre exige sesión y este permiso. */
export function puedeConstruirRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.constructor", "LEER"));
}

export function puedeSincronizarRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.sincronizacion", "ACTUALIZAR"));
}

/** Los nombres de tablas y campos de la base: el administrador del SIC y el de la red. Los demás ven de dónde sale el dato, sin esos nombres. */
export function puedeVerTablasRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.tablas", "LEER"));
}

/** Lo que la persona puede hacer en el módulo, para que la ayuda muestre solo eso. */
export function capacidadesAyudaRed({ descarga, mineria, construye, sincroniza }: { descarga: boolean; mineria: boolean; construye: boolean; sincroniza: boolean }): Capacidad[] {
  return [...(descarga ? (["RED_DESCARGA"] as const) : []), ...(mineria ? (["RED_MINERIA"] as const) : []), ...(construye ? (["RED_CONSTRUCTOR"] as const) : []), ...(sincroniza ? (["RED_SINCRONIZAR"] as const) : [])];
}
