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

export function puedeSincronizarRed(p: PermisosUsuario): boolean {
  return p.esAdmin || (accedeRedMonitoreo(p) && tienePermiso(p, "redMonitoreo.sincronizacion", "ACTUALIZAR"));
}
