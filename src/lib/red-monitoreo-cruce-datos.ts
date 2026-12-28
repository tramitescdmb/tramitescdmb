import { db } from "@/lib/db";
import { formatearFecha } from "@/lib/fecha";
import { obtenerPermisosUsuario, puedeAccederSeccion, verificarSesion } from "@/lib/permisos";
import { unirPermisos, type Permisos } from "@/lib/red-monitoreo-cruce";
import { veredaDe } from "@/lib/red-monitoreo-municipios";
import { sincaConfigurado } from "@/lib/sinca";
import { puntosSincaCacheado, puntosSincaVisitasCacheado } from "@/lib/visor-puntos-externos";

/** Trámites ambientales resueltos con ubicación: SINCA 1.0 y Trámites 2.0. Null para quien no puede consultar SINCA, como la consulta pública. */
export async function permisosAmbientales(): Promise<Permisos | null> {
  const sesion = await verificarSesion();
  const permisos = sesion && (await obtenerPermisosUsuario(sesion.userId));
  if (!permisos || !sincaConfigurado() || !puedeAccederSeccion(permisos, "SINCA_BASE")) return null;
  const [visitas, solicitudes, tramites, total] = await Promise.all([
    puntosSincaVisitasCacheado(),
    puntosSincaCacheado(),
    db.expediente.findMany({
      where: { estado: "APROBADO", ubicacionLat: { not: null }, ubicacionLon: { not: null }, ...(!permisos.esAdmin && { tramiteTipoId: { in: [...permisos.tramites.keys()] } }) },
      select: { id: true, numero: true, fechaCierre: true, ubicacionLat: true, ubicacionLon: true, tramiteTipo: { select: { nombre: true } } },
    }),
    db.sincaResolucion.count({ where: { numeroResolucion: { not: null } } }),
  ]);
  const permisosUnidos = unirPermisos(visitas.puntos, solicitudes.puntos, tramites.map((t) => ({ clave: t.id, tipo: t.tramiteTipo.nombre, numero: t.numero, estado: "Aprobado", fecha: t.fechaCierre && formatearFecha(t.fechaCierre), lat: t.ubicacionLat!, lon: t.ubicacionLon!, enlace: `/expedientes/${t.id}` })));
  return { total, permisos: permisosUnidos.map((p) => ({ ...p, vereda: veredaDe(p.lat, p.lon) })) };
}
