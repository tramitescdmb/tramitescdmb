/** El orden de la lista de sismos, aparte para que el navegador no cargue los límites de los municipios. */
export type ClaveOrden = "fecha" | "magnitud" | "lugar" | "municipio" | "profundidad" | "pga";
export type Orden = { clave: ClaveOrden; sube: boolean };

type Ordenable = { fecha: string; magnitud: number; lugar: string; municipio: string | null; profundidad: number; pga: number | null };

/** Lo que no tiene dato (sin registro, o epicentro fuera) queda al final en cualquier sentido; los empates, del más reciente al más antiguo. */
export function ordenarSismos<T extends Ordenable>(filas: T[], { clave, sube }: Orden): T[] {
  return [...filas].sort((a, b) => {
    const [x, y] = [a[clave], b[clave]];
    if (x === null || y === null) return x === y ? b.fecha.localeCompare(a.fecha) : x === null ? 1 : -1;
    const d = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string, "es");
    return (sube ? d : -d) || b.fecha.localeCompare(a.fecha);
  });
}
