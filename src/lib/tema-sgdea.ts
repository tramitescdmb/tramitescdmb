/**
 * Identidad visual del SGDEA como producto aparte del SIC: paleta y tipografía propias.
 * Los colores viven en variables CSS (src/app/globals.css, bloques `data-paleta-sgdea`); aquí solo se
 * decide qué producto es cada ruta y qué paleta usa la entidad.
 */

export type Producto = "sic" | "sgdea";

/** muestra y acento: colores de la muestra del selector «Colores del SGDEA» (menú lateral). */
export const PALETAS_SGDEA = [
  // Predeterminada: la misma del resto del SIC (la de la Red de monitoreo).
  { id: "sic", nombre: "Verde institucional", muestra: "#038f67", acento: "#ffffff" },
  { id: "tinta", nombre: "Azul tinta", muestra: "#1a2133", acento: "#8fb0dc" },
  { id: "petroleo", nombre: "Petróleo", muestra: "#1d2a2f", acento: "#74c6cf" },
  { id: "cobre", nombre: "Cobre y papel", muestra: "#26221f", acento: "#e2a98b" },
  // «Soft» (identidad de EME Soft): menú naranja, azul del logotipo y tipografía Metropolis.
  { id: "eme", nombre: "Soft", muestra: "#d3602b", acento: "#062862" },
  // «Verde» (estilo del sitio de Negocios Verdes): verde #038f67, lima #85c800, fondo crema y Work Sans.
  { id: "verde", nombre: "Verde", muestra: "#038f67", acento: "#85c800" },
  // «Nube» (como la nube de archivos de la entidad): franja verde #006E37, menú verde claro y activo azul #196780.
  { id: "nube", nombre: "Nube", muestra: "#006e37", acento: "#196780" },
] as const;

export type PaletaSgdea = (typeof PALETAS_SGDEA)[number]["id"];

export const PALETA_SGDEA_PREDETERMINADA: PaletaSgdea = "sic";

export function productoDeRuta(pathname: string): Producto {
  return pathname === "/correspondencia" || pathname.startsWith("/correspondencia/") ? "sgdea" : "sic";
}

export function paletaSgdeaValida(valor: unknown): valor is PaletaSgdea {
  return PALETAS_SGDEA.some((p) => p.id === valor);
}

/** Paleta de la entidad (predeterminada para todos); cada persona puede escoger otra en el menú lateral. */
export function paletaSgdea(): PaletaSgdea {
  const valor = process.env.SGDEA_PALETA;
  return paletaSgdeaValida(valor) ? valor : PALETA_SGDEA_PREDETERMINADA;
}
