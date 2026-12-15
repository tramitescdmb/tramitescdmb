/**
 * Identidad visual del SGDEA como producto aparte del SIC: paleta y tipografía propias.
 * Los colores viven en variables CSS (src/app/globals.css, bloques `data-paleta-sgdea`); aquí solo se
 * decide qué producto es cada ruta y qué paleta usa la entidad.
 */

export type Producto = "sic" | "sgdea";

export const PALETAS_SGDEA = [
  { id: "tinta", nombre: "Azul tinta" },
  { id: "petroleo", nombre: "Petróleo" },
  { id: "cobre", nombre: "Cobre y papel" },
] as const;

export type PaletaSgdea = (typeof PALETAS_SGDEA)[number]["id"];

export const PALETA_SGDEA_PREDETERMINADA: PaletaSgdea = "tinta";

export function productoDeRuta(pathname: string): Producto {
  return pathname === "/correspondencia" || pathname.startsWith("/correspondencia/") ? "sgdea" : "sic";
}

export function paletaSgdea(): PaletaSgdea {
  const valor = process.env.SGDEA_PALETA;
  return PALETAS_SGDEA.some((p) => p.id === valor) ? (valor as PaletaSgdea) : PALETA_SGDEA_PREDETERMINADA;
}
