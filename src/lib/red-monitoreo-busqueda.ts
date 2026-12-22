import { coincideTexto, POR_GRUPO, type GrupoBusqueda } from "@/lib/busqueda-global";
import type { PermisosUsuario } from "@/lib/permisos";
import { PARAMETROS, REDES } from "@/lib/red-monitoreo";
import { catalogoRed, direccionRed } from "@/lib/red-monitoreo-datos";
import { accedeRedMonitoreo } from "@/lib/red-monitoreo-permisos";
import { corrienteDe } from "@/lib/red-monitoreo-rios";

/** Estaciones y puntos con datos, por nombre, código, municipio o corriente. La consulta abre en el primer parámetro que mide cada uno. */
export async function buscarEstacionesRed(q: string, permisos: PermisosUsuario): Promise<GrupoBusqueda[]> {
  if (!accedeRedMonitoreo(permisos)) return [];
  const { estaciones, series } = await catalogoRed();
  const resultados = estaciones.flatMap((e) => {
    const corriente = e.red === "MDC" ? corrienteDe(e.codigo).nombre : "";
    if (!coincideTexto(`${e.nombre} ${e.codigo} ${e.municipio ?? ""} ${corriente}`, q)) return [];
    const parametro = PARAMETROS.find((p) => p.red === e.red && p.unidad !== null && series.some((s) => s.estacionId === e.id && s.parametro === p.codigo));
    if (!parametro) return [];
    return [
      {
        href: `/red-monitoreo?${direccionRed({ red: e.red, parametro: parametro.codigo, estacion: e.id, periodo: "todo" })}`,
        titulo: e.red === "MDC" && !e.nombre.includes(e.codigo) ? `${e.codigo} · ${e.nombre}` : e.nombre,
        detalle: [REDES[e.red].nombre, e.municipio, corriente].filter(Boolean).join(" · "),
      },
    ];
  });
  return resultados.length ? [{ modulo: "RED_MONITOREO", titulo: "Estaciones y puntos", verTodos: "/red-monitoreo", resultados: resultados.slice(0, POR_GRUPO) }] : [];
}
