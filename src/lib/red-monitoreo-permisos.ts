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

/** Lo que la persona puede hacer en el módulo, para que la ayuda muestre solo eso. */
export function capacidadesAyudaRed({ descarga, mineria, construye, sincroniza }: { descarga: boolean; mineria: boolean; construye: boolean; sincroniza: boolean }): Capacidad[] {
  return [...(descarga ? (["RED_DESCARGA"] as const) : []), ...(mineria ? (["RED_MINERIA"] as const) : []), ...(construye ? (["RED_CONSTRUCTOR"] as const) : []), ...(sincroniza ? (["RED_SINCRONIZAR"] as const) : [])];
}
